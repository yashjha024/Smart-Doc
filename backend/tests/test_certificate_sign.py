"""Phase B: certificate (SHA-256 / PAdES) signing and signature checking."""
import base64
import logging

import fitz
import pytest
from sqlalchemy import text

from app.database.session import SessionLocal
from app.routers import sign as sign_router
from tests.conftest import make_pdf
from tests.test_tools_api import download, run_job, upload

PASSWORD = "Correct-Horse-42"


@pytest.fixture(autouse=True)
def reset_rate_limit():
    sign_router._failures.clear()
    yield
    sign_router._failures.clear()


def create_and_sign(client, pdf: bytes, **extra):
    ref = upload(client, "contract.pdf", pdf)
    data = {"file_id": ref, "mode": "create", "password": PASSWORD, "name": "Asha Verma", "email": "asha@example.com",
            "reason": "I agree", "location": "Pune", **extra}
    return client.post("/api/sign/certificate", data=data)


def verify(client, pdf_bytes: bytes) -> dict:
    res = client.post("/api/sign/verify", json={"file_id": upload(client, "check.pdf", pdf_bytes)})
    assert res.status_code == 200, res.text
    return res.json()


def test_create_certificate_sign_and_verify(client):
    res = create_and_sign(client, make_pdf(2))
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["signer"]["name"] == "Asha Verma"
    assert body["signer"]["self_signed"] is True
    assert body["filename"] == "contract_signed.pdf"
    assert base64.b64decode(body["certificate_p12"])  # handed back for reuse

    report = verify(client, download(client, body["file_id"]))
    assert report["signature_count"] == 1
    sig = report["signatures"][0]
    assert sig["status"] == "valid"
    assert sig["hash_algorithm"] == "SHA-256"
    assert sig["signer"]["email"] == "asha@example.com"
    assert sig["self_signed"] is True and sig["trusted"] is False
    assert sig["reason"] == "I agree" and sig["location"] == "Pune"


def test_reuse_uploaded_certificate(client):
    p12 = base64.b64decode(create_and_sign(client, make_pdf(1)).json()["certificate_p12"])
    ref = upload(client, "second.pdf", make_pdf(1))
    res = client.post("/api/sign/certificate", data={"file_id": ref, "mode": "upload", "password": PASSWORD},
                      files={"certificate": ("me.p12", p12, "application/x-pkcs12")})
    assert res.status_code == 200, res.text
    assert "certificate_p12" not in res.json()  # nothing new to hand back
    assert verify(client, download(client, res.json()["file_id"]))["signatures"][0]["status"] == "valid"


def test_wrong_password_is_rejected_then_rate_limited(client):
    p12 = base64.b64decode(create_and_sign(client, make_pdf(1)).json()["certificate_p12"])
    ref = upload(client, "x.pdf", make_pdf(1))
    for _ in range(sign_router.FAIL_LIMIT):
        res = client.post("/api/sign/certificate", data={"file_id": ref, "mode": "upload", "password": "nope"},
                          files={"certificate": ("me.p12", p12)})
        assert res.status_code == 400
        assert "Wrong password" in res.json()["detail"]
    res = client.post("/api/sign/certificate", data={"file_id": ref, "mode": "upload", "password": PASSWORD},
                      files={"certificate": ("me.p12", p12)})
    assert res.status_code == 429


def test_not_a_certificate(client):
    ref = upload(client, "x.pdf", make_pdf(1))
    res = client.post("/api/sign/certificate", data={"file_id": ref, "mode": "upload", "password": "x"},
                      files={"certificate": ("fake.p12", b"not a certificate")})
    assert res.status_code == 400


def test_create_needs_name_and_password(client):
    ref = upload(client, "x.pdf", make_pdf(1))
    assert client.post("/api/sign/certificate", data={"file_id": ref, "mode": "create", "password": PASSWORD, "name": ""}).status_code == 400
    assert client.post("/api/sign/certificate", data={"file_id": ref, "mode": "create", "password": "123", "name": "A"}).status_code == 400


def test_edit_after_signing_is_detected(client, tmp_path):
    signed = download(client, create_and_sign(client, make_pdf(1)).json()["file_id"])
    path = tmp_path / "signed.pdf"
    path.write_bytes(signed)
    with fitz.open(path) as doc:  # append a change the way an editor would
        doc[0].insert_text((72, 300), "Added after signing")
        doc.save(path, incremental=True, encryption=fitz.PDF_ENCRYPT_KEEP)
    sig = verify(client, path.read_bytes())["signatures"][0]
    assert sig["status"] == "changed"


def test_tampered_bytes_break_the_signature(client):
    signed = bytearray(download(client, create_and_sign(client, make_pdf(1)).json()["file_id"]))
    i = signed.find(b"/MediaBox")
    signed[i + 1:i + 2] = b"m"  # flip one byte inside the signed range
    sig = verify(client, bytes(signed))["signatures"][0]
    assert sig["status"] in ("broken", "error")


def test_visual_signature_then_certificate(client):
    """Phase A stamp first, then the certificate signature covers the stamped file."""
    from tests.test_sign import RED, png_bytes
    pdf_ref = upload(client, "deal.pdf", make_pdf(1))
    sig_ref = upload(client, "sig.png", png_bytes(RED))
    stamped = run_job(client, "sign-pdf", [pdf_ref], {"items": [{"signature": sig_ref, "page": 1, "x": 50, "y": 50, "width": 100, "height": 50}]})
    assert stamped["status"] == "completed"
    res = client.post("/api/sign/certificate", data={"file_id": stamped["output_files"][0], "mode": "create",
                                                      "password": PASSWORD, "name": "Asha Verma"})
    assert res.status_code == 200, res.text
    assert res.json()["filename"] == "deal_signed.pdf"  # not deal_signed_signed.pdf
    assert verify(client, download(client, res.json()["file_id"]))["signatures"][0]["status"] == "valid"


def test_verify_unsigned_pdf(client):
    report = verify(client, make_pdf(1))
    assert report["signature_count"] == 0
    assert "no certificate signatures" in report["summary"]


def test_password_never_stored_or_logged(client, caplog):
    caplog.set_level(logging.DEBUG)
    unique = "Unique-Secret-Pass-9981"
    ref = upload(client, "x.pdf", make_pdf(1))
    res = client.post("/api/sign/certificate", data={"file_id": ref, "mode": "create", "password": unique, "name": "Asha"})
    assert res.status_code == 200
    # wrong password path too
    p12 = base64.b64decode(res.json()["certificate_p12"])
    client.post("/api/sign/certificate", data={"file_id": ref, "mode": "upload", "password": unique + "x"}, files={"certificate": ("c.p12", p12)})
    assert unique not in caplog.text
    with SessionLocal() as db:
        for table in ("processing_jobs", "file_records"):
            rows = db.execute(text(f"SELECT * FROM {table}")).fetchall()
            assert unique not in repr(rows)
