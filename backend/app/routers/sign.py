"""Certificate signing and signature checking.

These are direct requests, not jobs: job settings are stored in the database, and a
certificate password must never be. The certificate travels in this request body only
(it is a few KB, so it never needs Vercel Blob, which is public).
"""
import base64
import threading
import time
from collections import defaultdict, deque

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.routers.maintenance import maybe_cleanup
from app.services.certificate_sign import (
    MAX_P12_BYTES, CertificateError, create_self_signed_p12, load_signer, sign_pdf_bytes, signer_info,
)
from app.services.handlers.common import load_input, stem_of, store_output
from app.services.signature_verify import verify_pdf_signatures

router = APIRouter()

# Slow down password guessing: at most FAIL_LIMIT wrong passwords per IP per window.
FAIL_LIMIT, FAIL_WINDOW = 8, 600
_failures: dict[str, deque] = defaultdict(deque)
_lock = threading.Lock()


def _client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for", "")
    return forwarded.split(",")[0].strip() or (request.client.host if request.client else "unknown")


def _check_rate(ip: str) -> None:
    with _lock:
        q = _failures[ip]
        while q and q[0] < time.monotonic() - FAIL_WINDOW:
            q.popleft()
        if len(q) >= FAIL_LIMIT:
            raise HTTPException(status_code=429, detail="Too many wrong passwords. Wait a few minutes and try again.")


def _record_failure(ip: str) -> None:
    with _lock:
        _failures[ip].append(time.monotonic())


def _load_pdf(db: Session, file_id: str) -> tuple[bytes, str]:
    try:
        record, path = load_input(db, file_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    if not record.original_filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Please choose a PDF.")
    return path.read_bytes(), stem_of(record)


@router.post("/certificate")
def sign_with_certificate(  # sync on purpose: pyHanko runs its own event loop, so it can't be called from one
    request: Request,
    file_id: str = Form(...),
    mode: str = Form("upload"),  # "upload" (your .p12/.pfx) or "create" (new self-signed certificate)
    password: str = Form(""),
    certificate: UploadFile | None = File(None),
    name: str = Form(""),
    email: str = Form(""),
    reason: str = Form(""),
    location: str = Form(""),
    timestamp: bool = Form(False),
    db: Session = Depends(get_db),
):
    ip = _client_ip(request)
    _check_rate(ip)
    if len(password) > 256:
        raise HTTPException(status_code=400, detail="That password is too long.")

    new_p12: bytes | None = None
    try:
        if mode == "create":
            new_p12 = create_self_signed_p12(name, email or None, password)
            p12 = new_p12
        elif mode == "upload":
            if certificate is None:
                raise CertificateError("Upload your certificate file (.p12 or .pfx).")
            p12 = certificate.file.read(MAX_P12_BYTES + 1)
        else:
            raise HTTPException(status_code=400, detail="Unknown signing mode.")
        signer = load_signer(p12, password)
    except CertificateError as exc:
        if mode == "upload":
            _record_failure(ip)
        raise HTTPException(status_code=400, detail=str(exc))

    maybe_cleanup()
    pdf, stem = _load_pdf(db, file_id)
    try:
        signed = sign_pdf_bytes(pdf, signer, reason=reason, location=location, timestamp=timestamp)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    out_name = f"{stem}_signed.pdf" if not stem.endswith("_signed") else f"{stem}.pdf"
    ref = store_output(db, signed, out_name, "application/pdf")
    info = signer_info(signer)
    response = {
        "file_id": ref,
        "filename": out_name,
        "signer": {"name": info.name, "email": info.email, "issuer": info.issuer,
                   "self_signed": info.self_signed, "valid_until": info.valid_until},
        "timestamped": timestamp,
    }
    if new_p12 is not None:
        # Handed back once so the user can keep and reuse it; never stored on the server.
        response["certificate_p12"] = base64.b64encode(new_p12).decode()
    return response


class VerifyRequest(BaseModel):
    file_id: str


@router.post("/verify")
def verify(body: VerifyRequest, db: Session = Depends(get_db)):
    pdf, _ = _load_pdf(db, body.file_id)
    try:
        return verify_pdf_signatures(pdf)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
