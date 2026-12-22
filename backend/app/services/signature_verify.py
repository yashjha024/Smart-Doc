"""Checks the certificate signatures in a PDF and explains the result in plain words."""
import io
import logging
from typing import Any

from pyhanko.pdf_utils.reader import PdfFileReader
from pyhanko.sign.validation.status import SignatureCoverageLevel
from pyhanko.sign.validation import validate_pdf_signature

# pyHanko logs a full traceback when a certificate isn't trusted (e.g. self-signed),
# which is an expected outcome here, not an error.
logging.getLogger("pyhanko").setLevel(logging.CRITICAL)
logging.getLogger("pyhanko_certvalidator").setLevel(logging.CRITICAL)

MAX_SIGNATURES = 50


def _text(sig, key: str) -> str | None:
    try:
        value = sig.sig_object.get(key)
        return str(value) if value else None
    except Exception:
        return None


def _when(status) -> str | None:
    ts = getattr(status, "timestamp_validity", None)
    if ts is not None and getattr(ts, "timestamp", None):
        return ts.timestamp.isoformat()
    dt = getattr(status, "signer_reported_dt", None)
    return dt.isoformat() if dt else None


def verify_pdf_signatures(pdf: bytes) -> dict[str, Any]:
    try:
        reader = PdfFileReader(io.BytesIO(pdf), strict=False)
        embedded = list(reader.embedded_signatures)
    except Exception:
        raise ValueError("This file could not be opened as a PDF.")

    results = []
    for sig in embedded[:MAX_SIGNATURES]:
        entry: dict[str, Any] = {"field": sig.field_name}
        try:
            status = validate_pdf_signature(sig)
        except Exception:
            entry.update(status="error", summary="This signature couldn't be checked. It may be damaged or use an unsupported format.")
            results.append(entry)
            continue

        cert = status.signing_cert
        subject, issuer = cert.subject.native, cert.issuer.native
        whole_file = status.coverage == SignatureCoverageLevel.ENTIRE_FILE
        intact_and_valid = bool(status.intact and status.valid)
        self_signed = cert.self_signed != "no"
        has_timestamp = getattr(status, "timestamp_validity", None) is not None
        level = getattr(status.modification_level, "name", str(status.modification_level))

        if not intact_and_valid:
            verdict, summary = "broken", "The document was altered after it was signed — this signature is no longer valid."
        elif not whole_file:
            verdict, summary = "changed", "The signature is valid for the version that was signed, but the document was changed afterwards."
        else:
            verdict, summary = "valid", "The document hasn't been changed since it was signed."

        entry.update(
            status=verdict,
            summary=summary,
            signer={"name": subject.get("common_name"), "email": subject.get("email_address"),
                    "organization": subject.get("organization_name")},
            issuer=issuer.get("common_name") or issuer.get("organization_name"),
            self_signed=self_signed,
            trusted=bool(status.trusted),
            identity=("Verified by a trusted certificate authority" if status.trusted
                      else "Self-signed — the signer's identity isn't confirmed by an authority" if self_signed
                      else "Issued by an authority this checker doesn't recognise"),
            signed_at=_when(status),
            timestamped=has_timestamp,
            hash_algorithm=(status.md_algorithm or "").upper().replace("SHA", "SHA-") or None,
            covers_whole_file=whole_file,
            changes_after_signing=None if whole_file else level,
            reason=_text(sig, "/Reason"),
            location=_text(sig, "/Location"),
            certificate_valid_until=cert.not_valid_after.date().isoformat(),
        )
        results.append(entry)

    return {
        "signature_count": len(embedded),
        "signatures": results,
        "summary": ("This PDF has no certificate signatures." if not embedded
                    else "All signatures are valid and the document is unchanged." if all(r.get("status") == "valid" for r in results)
                    else "Some signatures have problems — see the details."),
    }
