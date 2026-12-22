"""Sign PDF (visual signature): background removal and stamping."""
import io

import fitz
import numpy as np
import pytest
from PIL import Image, ImageDraw

from app.services.handlers.signature_clean import clean_signature
from tests.conftest import make_pdf
from tests.test_tools_api import download, run_job, upload


def signature_photo(size=(900, 400), shadow=True) -> Image.Image:
    """Dark-blue strokes on paper, with a lighting gradient like a phone photo."""
    w, h = size
    x = np.linspace(0, 1, w)[None, :].repeat(h, 0)
    paper = (235 - (70 * x if shadow else 0)).astype(np.uint8)  # right side in shadow
    img = Image.fromarray(np.stack([paper, paper, paper - 5], -1).astype(np.uint8), "RGB")
    d = ImageDraw.Draw(img)
    d.line([(150, 250), (300, 120), (420, 260), (560, 140), (720, 230)], fill=(30, 40, 110), width=12)
    return img


def png_bytes(img: Image.Image) -> bytes:
    buf = io.BytesIO(); img.save(buf, "PNG"); return buf.getvalue()


def jpg_bytes(img: Image.Image) -> bytes:
    buf = io.BytesIO(); img.convert("RGB").save(buf, "JPEG", quality=92); return buf.getvalue()


# ─── Background removal ─────────────────────────────────────────────────────

def test_clean_signature_removes_paper_and_shadow():
    out = clean_signature(signature_photo())
    alpha = np.asarray(out.getchannel("A"))
    assert out.mode == "RGBA"
    # Cropped to the ink (plus padding), not the whole 900x400 photo.
    assert out.width < 650 and out.height < 200
    # Corners are paper → transparent, even the shadowed right side.
    for corner in (alpha[0, 0], alpha[0, -1], alpha[-1, 0], alpha[-1, -1]):
        assert corner == 0
    # Plenty of solid ink survives.
    assert (alpha > 200).sum() > 2000


@pytest.mark.parametrize("color,expected", [("black", (20, 20, 25)), ("blue", (18, 52, 160))])
def test_clean_signature_recolours(color, expected):
    out = np.asarray(clean_signature(signature_photo(), color))
    ink = out[out[..., 3] > 200]
    assert tuple(ink[0, :3]) == expected


def test_clean_signature_keeps_existing_transparency():
    img = Image.new("RGBA", (300, 120), (0, 0, 0, 0))
    ImageDraw.Draw(img).line([(20, 60), (280, 60)], fill=(0, 0, 0, 255), width=8)
    out = clean_signature(img)
    assert out.height < 40  # cropped around the line


def test_clean_signature_blank_paper_fails_clearly():
    with pytest.raises(ValueError, match="couldn't find a signature"):
        clean_signature(Image.new("RGB", (400, 300), (240, 240, 240)))


def test_clean_signature_job(client):
    ref = upload(client, "my signature.jpg", jpg_bytes(signature_photo()))
    job = run_job(client, "clean-signature", [ref], {"color": "blue"})
    assert job["status"] == "completed", job["error_information"]
    out = Image.open(io.BytesIO(download(client, job["output_files"][0])))
    assert out.mode == "RGBA"
    assert job["result_metadata"]["tool_specific"]["width"] == out.width


# ─── Stamping ───────────────────────────────────────────────────────────────

RED = Image.new("RGBA", (200, 100), (220, 0, 0, 255))


def red_box(page_png: Image.Image) -> tuple[int, int, int, int]:
    arr = np.asarray(page_png.convert("RGB")).astype(int)
    mask = (arr[..., 0] > 180) & (arr[..., 1] < 80) & (arr[..., 2] < 80)
    ys, xs = np.nonzero(mask)
    return xs.min(), ys.min(), xs.max() + 1, ys.max() + 1


def render(pdf: bytes, page: int = 0) -> Image.Image:
    with fitz.open(stream=pdf, filetype="pdf") as doc:
        pix = doc[page].get_pixmap()  # 72 dpi: 1 px = 1 pt, page shown with its rotation
        return Image.frombytes("RGB", (pix.width, pix.height), pix.samples)


def sign(client, pdf: bytes, items: list[dict]) -> dict:
    pdf_ref = upload(client, "contract.pdf", pdf)
    sig_ref = upload(client, "sig.png", png_bytes(RED))
    for item in items:
        item["signature"] = sig_ref
    return run_job(client, "sign-pdf", [pdf_ref], {"items": items})


def test_sign_pdf_places_signature(client):
    job = sign(client, make_pdf(2), [{"page": 2, "x": 100, "y": 300, "width": 160, "height": 80, "rotation": 0}])
    assert job["status"] == "completed", job["error_information"]
    out = download(client, job["output_files"][0])
    x0, y0, x1, y1 = red_box(render(out, 1))
    assert abs(x0 - 100) <= 1 and abs(y0 - 300) <= 1 and abs(x1 - 260) <= 1 and abs(y1 - 380) <= 1
    with pytest.raises(ValueError):  # page 1 untouched
        red_box(render(out, 0))


def test_sign_pdf_rotates_about_centre(client):
    job = sign(client, make_pdf(1), [{"page": 1, "x": 200, "y": 200, "width": 160, "height": 80, "rotation": 90}])
    assert job["status"] == "completed", job["error_information"]
    x0, y0, x1, y1 = red_box(render(download(client, job["output_files"][0])))
    # A 160x80 box turned 90° about its centre (280, 240) becomes 80 wide, 160 tall.
    assert abs((x1 - x0) - 80) <= 2 and abs((y1 - y0) - 160) <= 2
    assert abs((x0 + x1) / 2 - 280) <= 2 and abs((y0 + y1) / 2 - 240) <= 2


@pytest.mark.parametrize("page_rotation", [90, 180, 270])
def test_sign_pdf_on_rotated_pages(client, page_rotation):
    doc = fitz.open(); page = doc.new_page(width=595, height=842); page.set_rotation(page_rotation)
    job = sign(client, doc.tobytes(), [{"page": 1, "x": 50, "y": 60, "width": 120, "height": 60, "rotation": 0}])
    assert job["status"] == "completed", job["error_information"]
    x0, y0, x1, y1 = red_box(render(download(client, job["output_files"][0])))
    # Coordinates are in the page as displayed, whatever its rotation.
    assert (abs(x0 - 50), abs(y0 - 60), abs(x1 - 170), abs(y1 - 120)) <= (1, 1, 1, 1)


def test_sign_pdf_rejects_bad_page(client):
    job = sign(client, make_pdf(1), [{"page": 3, "x": 0, "y": 0, "width": 10, "height": 10}])
    assert job["status"] == "failed"
    assert "doesn't exist" in job["error_information"]


def test_sign_pdf_needs_placements(client):
    job = run_job(client, "sign-pdf", [upload(client, "a.pdf", make_pdf(1))], {"items": []})
    assert job["status"] == "failed"
    assert "at least one" in job["error_information"]
