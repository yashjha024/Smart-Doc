"""Stamps signature images onto PDF pages.

configuration = {"items": [{"signature": <file ref of a PNG>, "page": 1-based page number,
                            "x", "y", "width", "height": box in PDF points, measured from the
                            top-left of the page *as displayed* (after the page's own rotation),
                            "rotation": degrees clockwise}]}
"""
import io
import math
import shutil
import uuid
from typing import Any, Dict

import fitz  # PyMuPDF
from PIL import Image
from sqlalchemy.orm import Session

from app.core.config import settings
from app.services.handlers.base import BaseHandler
from app.services.handlers.common import load_input, stem_of, store_output
from app.services.job_service import JobService

MAX_ITEMS = 500


def _num(item: dict, key: str) -> float:
    try:
        value = float(item[key])
    except (KeyError, TypeError, ValueError):
        raise ValueError(f"Signature placement is missing '{key}'.")
    if not math.isfinite(value):
        raise ValueError(f"Signature placement has an invalid '{key}'.")
    return value


def rotated_png(png: bytes, degrees: float) -> bytes:
    """PNG rotated clockwise by `degrees`, on an expanded transparent canvas."""
    if abs(degrees % 360) < 0.01:
        return png
    img = Image.open(io.BytesIO(png)).convert("RGBA")
    img = img.rotate(-degrees, expand=True, resample=Image.BICUBIC)  # Pillow rotates counter-clockwise
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def stamp(page: "fitz.Page", png: bytes, x: float, y: float, w: float, h: float, rotation: float) -> None:
    """Place `png` so that, before rotation, it fills the box (x, y, w, h); then rotate it
    about the box centre. Coordinates are in the page's displayed orientation."""
    theta = math.radians(rotation)
    cos, sin = abs(math.cos(theta)), abs(math.sin(theta))
    bw, bh = w * cos + h * sin, w * sin + h * cos  # bounding box of the rotated signature
    cx, cy = x + w / 2, y + h / 2
    shown = fitz.Rect(cx - bw / 2, cy - bh / 2, cx + bw / 2, cy + bh / 2)
    # Map from displayed to unrotated page space; `rotate` keeps the image upright on rotated pages.
    page.insert_image(shown * page.derotation_matrix, stream=rotated_png(png, rotation),
                      rotate=page.rotation, keep_proportion=False, overlay=True)


class PdfSignHandler(BaseHandler):
    @classmethod
    def execute(cls, job_id: str, db: Session, **kwargs) -> Dict[str, Any]:
        job = JobService(db).get_job(job_id)
        if not job.input_files:
            raise ValueError("Please add a PDF to sign.")
        items = (job.configuration or {}).get("items") or []
        if not isinstance(items, list) or not items:
            raise ValueError("Place at least one signature on the document.")
        if len(items) > MAX_ITEMS:
            raise ValueError(f"You can place up to {MAX_ITEMS} signatures at once.")

        record, path = load_input(db, job.input_files[0])

        # Load each signature image once.
        images: dict[str, bytes] = {}
        for item in items:
            ref = item.get("signature") if isinstance(item, dict) else None
            if not ref:
                raise ValueError("A placed signature is missing its image.")
            if ref not in images:
                _, sig_path = load_input(db, ref)
                data = sig_path.read_bytes()
                try:
                    Image.open(io.BytesIO(data)).verify()
                except Exception:
                    raise ValueError("A signature image could not be read.")
                images[ref] = data

        try:
            doc = fitz.open(path)
        except Exception:
            raise ValueError("This file could not be opened as a PDF.")

        with doc:
            if doc.needs_pass:
                raise ValueError("Password-protected PDFs can't be signed.")
            already_signed = bool(doc.get_sigflags() > 0)
            page_count = len(doc)

            # Validate everything before changing anything.
            placements = []
            for item in items:
                page_no = int(_num(item, "page"))
                if not 1 <= page_no <= page_count:
                    raise ValueError(f"Page {page_no} doesn't exist (this PDF has {page_count} pages).")
                x, y, w, h = (_num(item, k) for k in ("x", "y", "width", "height"))
                if w <= 0 or h <= 0:
                    raise ValueError("A signature has no size.")
                rotation = _num(item, "rotation") if "rotation" in item else 0.0
                placements.append((page_no - 1, images[item["signature"]], x, y, w, h, rotation))

            if not already_signed:
                for page_index, png, *box in placements:
                    stamp(doc[page_index], png, *box)
                data = doc.tobytes(garbage=3, deflate=True)

        if already_signed:
            # Append the changes as an incremental update so earlier certificate signatures keep
            # their original bytes (viewers will still report the document as changed after signing).
            settings.temp_dir.mkdir(parents=True, exist_ok=True)
            tmp = settings.temp_dir / f"{uuid.uuid4().hex}.pdf"
            try:
                shutil.copyfile(path, tmp)
                with fitz.open(tmp) as inc:
                    for page_index, png, *box in placements:
                        stamp(inc[page_index], png, *box)
                    inc.save(tmp, incremental=True, encryption=fitz.PDF_ENCRYPT_KEEP)
                data = tmp.read_bytes()
            finally:
                tmp.unlink(missing_ok=True)

        ref = store_output(db, data, f"{stem_of(record)}_signed.pdf", "application/pdf")
        return {
            "output_files": [ref],
            "metadata": {"tool_specific": {
                "output_format": "pdf", "signatures_placed": len(items), "page_count": page_count,
                "had_certificate_signatures": already_signed,
            }},
        }
