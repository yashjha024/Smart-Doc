import math
from typing import Any, Dict

from sqlalchemy.orm import Session

from app.services.handlers.base import BaseHandler
from app.services.handlers.common import encode_like_source, load_input, open_image, stem_of, store_output
from app.services.job_service import JobService

RATIOS = {"1:1": (1, 1), "4:3": (4, 3), "3:2": (3, 2), "16:9": (16, 9), "4:5": (4, 5), "9:16": (9, 16)}
POSITIONS = {"center", "start", "end"}


def pixels_from_box(box: Any, w: int, h: int) -> tuple[int, int, int, int]:
    """Turn {x, y, width, height} (fractions 0-1 of the picture as displayed, i.e. after EXIF
    rotation) into whole pixels (left, top, right, bottom) inside a w x h image."""
    try:
        x, y, bw, bh = (float(box[k]) for k in ("x", "y", "width", "height"))
    except (KeyError, TypeError, ValueError):
        raise ValueError("The crop frame is incomplete.")
    if not all(math.isfinite(v) for v in (x, y, bw, bh)) or bw <= 0 or bh <= 0:
        raise ValueError("The crop frame has no size.")
    left, top = min(max(round(x * w), 0), w - 1), min(max(round(y * h), 0), h - 1)
    right = min(max(round((x + bw) * w), left + 1), w)
    bottom = min(max(round((y + bh) * h), top + 1), h)
    return left, top, right, bottom


def pixels_from_ratio(ratio_key: str, position: str, w: int, h: int) -> tuple[int, int, int, int]:
    """Largest box with the given ratio that fits inside the image."""
    if ratio_key not in RATIOS:
        raise ValueError(f"Unknown aspect ratio: {ratio_key}")
    if position not in POSITIONS:
        position = "center"
    rw, rh = RATIOS[ratio_key]
    if w * rh > h * rw:
        crop_w, crop_h = round(h * rw / rh), h
    else:
        crop_w, crop_h = w, round(w * rh / rw)
    crop_w, crop_h = max(1, crop_w), max(1, crop_h)

    def offset(free: int) -> int:
        return 0 if position == "start" else free if position == "end" else free // 2

    left, top = offset(w - crop_w), offset(h - crop_h)
    return left, top, left + crop_w, top + crop_h


class ImageCropHandler(BaseHandler):
    """Crops to a frame the user dragged (box), or to an aspect ratio, keeping as much of the
    image as possible (ratio + position: center, start = top/left, end = bottom/right)."""

    @classmethod
    def execute(cls, job_id: str, db: Session, **kwargs) -> Dict[str, Any]:
        job = JobService(db).get_job(job_id)
        if not job.input_files:
            raise ValueError("Please add an image to crop.")
        config = job.configuration or {}
        box = config.get("box")

        record, path = load_input(db, job.input_files[0])
        img = open_image(path)
        src_format = img.format
        w, h = img.size

        if box is not None:
            area = pixels_from_box(box, w, h)
            suffix = "cropped"
        else:
            ratio_key = config.get("ratio", "1:1")
            area = pixels_from_ratio(ratio_key, config.get("position", "center"), w, h)
            suffix = ratio_key.replace(":", "x")
        new_size = [area[2] - area[0], area[3] - area[1]]

        data, ext, mime = encode_like_source(img.crop(area), src_format)
        ref = store_output(db, data, f"{stem_of(record)}_{suffix}.{ext}", mime)
        return {
            "output_files": [ref],
            "metadata": {
                "tool_specific": {"original_size": [w, h], "new_size": new_size, "output_format": ext, "output_bytes": len(data)},
            },
        }
