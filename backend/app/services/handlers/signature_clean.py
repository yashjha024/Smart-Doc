"""Turns a photo or scan of a handwritten signature into a transparent PNG.

1. Flatten the lighting: divide the greyscale image by a heavily blurred copy, so paper
   becomes ~1.0 everywhere even with shadows or a phone-camera gradient.
2. Find the ink/paper split with Otsu's threshold on "darkness" (1 - flattened value).
3. Turn darkness into a soft alpha ramp around that threshold (smooth, anti-aliased edges).
4. Colour the ink (original colours, or black/blue) and crop to it.
No AI model: Pillow + numpy only, so it runs anywhere (including Vercel).
"""
import io
from typing import Any, Dict

import numpy as np
from PIL import Image, ImageFilter
from sqlalchemy.orm import Session

from app.services.handlers.base import BaseHandler
from app.services.handlers.common import load_input, open_image, stem_of, store_output
from app.services.job_service import JobService

MAX_SIDE = 1600  # plenty for a signature; keeps stamped PDFs small
COLORS = {"black": (20, 20, 25), "blue": (18, 52, 160)}


def otsu_threshold(values: np.ndarray) -> float:
    """Otsu's method on values in [0, 1]."""
    hist, edges = np.histogram(values, bins=256, range=(0.0, 1.0))
    hist = hist.astype(np.float64)
    total = hist.sum()
    if total == 0:
        return 0.5
    centers = (edges[:-1] + edges[1:]) / 2
    weight_bg = np.cumsum(hist)
    weight_fg = total - weight_bg
    mean_bg = np.cumsum(hist * centers) / np.maximum(weight_bg, 1e-9)
    mean_fg = ((hist * centers).sum() - np.cumsum(hist * centers)) / np.maximum(weight_fg, 1e-9)
    between = weight_bg * weight_fg * (mean_bg - mean_fg) ** 2
    best = between.max()
    if best <= 0:
        return 0.0
    # Clean scans give a flat plateau between paper and ink (every split there is equally
    # good); taking its middle instead of its first bin keeps the threshold between the two.
    plateau = centers[between >= best * 0.995]
    return float((plateau.min() + plateau.max()) / 2)


def clean_signature(img: Image.Image, color: str = "original") -> Image.Image:
    # Already transparent (e.g. a PNG exported from an app)? Keep its alpha.
    if "A" in img.getbands() and np.asarray(img.getchannel("A")).min() < 250:
        rgba = img.convert("RGBA")
        alpha = np.asarray(rgba.getchannel("A"), dtype=np.float64) / 255.0
        rgb = np.asarray(rgba.convert("RGB"), dtype=np.float64)
    else:
        rgb_img = img.convert("RGB")
        if max(rgb_img.size) > MAX_SIDE * 2:  # work at a sane size
            rgb_img.thumbnail((MAX_SIDE * 2, MAX_SIDE * 2), Image.LANCZOS)
        rgb = np.asarray(rgb_img, dtype=np.float64)
        gray_img = rgb_img.convert("L")
        gray = np.asarray(gray_img, dtype=np.float64)
        radius = max(gray_img.size) / 25
        background = np.asarray(gray_img.filter(ImageFilter.GaussianBlur(radius)), dtype=np.float64)
        flattened = np.clip(gray / np.maximum(background, 1.0), 0.0, 1.0)
        darkness = 1.0 - flattened
        threshold = otsu_threshold(darkness)
        if threshold < 0.04:  # almost no contrast: nothing that looks like ink
            raise ValueError("We couldn't find a signature in this image. Try a clearer photo on plain paper.")
        alpha = np.clip((darkness - 0.5 * threshold) / threshold, 0.0, 1.0)
        # Drop faint noise so stray specks don't widen the crop.
        alpha[alpha < 0.08] = 0.0

    if alpha.max() == 0:
        raise ValueError("We couldn't find a signature in this image. Try a clearer photo on plain paper.")

    out = np.zeros((*alpha.shape, 4), dtype=np.uint8)
    if color in COLORS:
        out[..., :3] = COLORS[color]
    else:
        # Original ink colour, slightly deepened so it doesn't look washed out.
        out[..., :3] = np.clip(rgb * 0.85, 0, 255).astype(np.uint8)
    out[..., 3] = (alpha * 255).astype(np.uint8)
    result = Image.fromarray(out, "RGBA")

    bbox = result.getchannel("A").point(lambda a: 255 if a > 25 else 0).getbbox()
    if not bbox:
        raise ValueError("We couldn't find a signature in this image. Try a clearer photo on plain paper.")
    pad = 6
    left, top, right, bottom = bbox
    result = result.crop((max(0, left - pad), max(0, top - pad), min(result.width, right + pad), min(result.height, bottom + pad)))
    if max(result.size) > MAX_SIDE:
        result.thumbnail((MAX_SIDE, MAX_SIDE), Image.LANCZOS)
    return result


class SignatureCleanHandler(BaseHandler):
    @classmethod
    def execute(cls, job_id: str, db: Session, **kwargs) -> Dict[str, Any]:
        job = JobService(db).get_job(job_id)
        if not job.input_files:
            raise ValueError("Please add a photo or scan of your signature.")
        color = (job.configuration or {}).get("color", "original")
        record, path = load_input(db, job.input_files[0])
        result = clean_signature(open_image(path), color)
        buf = io.BytesIO()
        result.save(buf, format="PNG", optimize=True)
        ref = store_output(db, buf.getvalue(), f"{stem_of(record)}_signature.png", "image/png")
        return {
            "output_files": [ref],
            "metadata": {"tool_specific": {"output_format": "png", "width": result.width, "height": result.height}},
        }
