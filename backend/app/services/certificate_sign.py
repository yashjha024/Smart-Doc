"""Certificate (cryptographic) PDF signatures with pyHanko.

The PDF's bytes are hashed with SHA-256 and the hash is signed with the user's private key,
embedded as a PAdES signature (ETSI.CAdES.detached). Any later change to the signed bytes
breaks the signature, and PDF readers show who signed and when.

Private keys and passwords are only ever held in memory for the length of one request:
never written to disk, the database or the logs.
"""
import datetime
import io
import logging
import uuid
from dataclasses import dataclass

from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.hazmat.primitives.serialization import pkcs12
from cryptography.x509.oid import NameOID
from pyhanko.pdf_utils.incremental_writer import IncrementalPdfFileWriter
from pyhanko.pdf_utils.reader import PdfFileReader
from pyhanko.sign import fields, signers, timestamps

logger = logging.getLogger(__name__)

# Public RFC 3161 timestamp authority (free, no account). Only contacted when asked.
TIMESTAMP_URL = "http://timestamp.digicert.com"
MAX_P12_BYTES = 100 * 1024


class CertificateError(ValueError):
    """Wrong password, not a certificate file, or an unusable key. Message is safe to show."""


@dataclass
class SignerInfo:
    name: str | None
    email: str | None
    issuer: str | None
    self_signed: bool
    valid_until: str | None


def create_self_signed_p12(name: str, email: str | None, password: str) -> bytes:
    """A new RSA-2048 key and a 3-year self-signed certificate, as a password-protected .p12."""
    name = name.strip()
    if not name or len(name) > 100:
        raise CertificateError("Enter your name (up to 100 characters).")
    if len(password) < 6:
        raise CertificateError("Choose a password of at least 6 characters for your certificate file.")
    attrs = [x509.NameAttribute(NameOID.COMMON_NAME, name)]
    if email:
        email = email.strip()
        if "@" not in email or len(email) > 120:
            raise CertificateError("That email address doesn't look right.")
        attrs.append(x509.NameAttribute(NameOID.EMAIL_ADDRESS, email))
    subject = x509.Name(attrs)
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    now = datetime.datetime.now(datetime.timezone.utc)
    builder = (
        x509.CertificateBuilder()
        .subject_name(subject).issuer_name(subject)
        .public_key(key.public_key())
        .serial_number(x509.random_serial_number())
        .not_valid_before(now - datetime.timedelta(minutes=5))
        .not_valid_after(now + datetime.timedelta(days=365 * 3))
        .add_extension(x509.BasicConstraints(ca=False, path_length=None), critical=True)
        .add_extension(x509.KeyUsage(
            digital_signature=True, content_commitment=True, key_encipherment=False, data_encipherment=False,
            key_agreement=False, key_cert_sign=False, crl_sign=False, encipher_only=False, decipher_only=False,
        ), critical=True)
    )
    if email:
        builder = builder.add_extension(x509.SubjectAlternativeName([x509.RFC822Name(email)]), critical=False)
    cert = builder.sign(key, hashes.SHA256())
    return pkcs12.serialize_key_and_certificates(
        name.encode()[:64], key, cert, None, serialization.BestAvailableEncryption(password.encode()),
    )


def load_signer(p12: bytes, password: str) -> signers.SimpleSigner:
    if not p12 or len(p12) > MAX_P12_BYTES:
        raise CertificateError("Upload a certificate file (.p12 or .pfx).")
    try:
        signer = signers.SimpleSigner.load_pkcs12_data(p12, other_certs=[], passphrase=password.encode() if password else None)
    except Exception:
        signer = None  # never log: the exception may relate to the key material
    if signer is None:
        raise CertificateError("Wrong password, or this isn't a valid certificate file.")
    cert = signer.signing_cert
    now = datetime.datetime.now(datetime.timezone.utc)
    if cert.not_valid_after < now:
        raise CertificateError("This certificate has expired.")
    if cert.not_valid_before > now:
        raise CertificateError("This certificate isn't valid yet.")
    return signer


def signer_info(signer: signers.SimpleSigner) -> SignerInfo:
    cert = signer.signing_cert
    subject = cert.subject.native
    issuer = cert.issuer.native
    return SignerInfo(
        name=subject.get("common_name"),
        email=subject.get("email_address"),
        issuer=issuer.get("common_name") or issuer.get("organization_name"),
        self_signed=cert.self_signed != "no",
        valid_until=cert.not_valid_after.date().isoformat(),
    )


def sign_pdf_bytes(pdf: bytes, signer: signers.SimpleSigner, *, reason: str | None = None,
                   location: str | None = None, timestamp: bool = False) -> bytes:
    """Adds an invisible PAdES signature (SHA-256) as an incremental update."""
    try:
        reader = PdfFileReader(io.BytesIO(pdf), strict=False)
    except Exception:
        raise ValueError("This file could not be opened as a PDF.")
    if reader.encrypted:
        raise ValueError("Password-protected PDFs can't be signed.")

    meta = signers.PdfSignatureMetadata(
        field_name=f"FileCraft_{uuid.uuid4().hex[:8]}",
        md_algorithm="sha256",
        subfilter=fields.SigSeedSubFilter.PADES,
        reason=(reason or "").strip()[:200] or None,
        location=(location or "").strip()[:200] or None,
    )
    timestamper = timestamps.HTTPTimeStamper(TIMESTAMP_URL, timeout=15) if timestamp else None
    out = io.BytesIO()
    try:
        writer = IncrementalPdfFileWriter(io.BytesIO(pdf), strict=False)
        signers.PdfSigner(meta, signer, timestamper=timestamper).sign_pdf(writer, output=out)
    except Exception as exc:
        if timestamp and "timestamp" in type(exc).__name__.lower() + str(exc).lower():
            raise ValueError("The timestamp server didn't respond. Try again, or sign without a timestamp.")
        logger.error("Certificate signing failed: %s", type(exc).__name__)
        raise ValueError("This PDF couldn't be signed. It may be damaged.")
    return out.getvalue()
