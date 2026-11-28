"""Password hashing and random-token helpers.

Passwords and recovery codes are hashed with Argon2id (memory-hard, so brute
forcing a leaked hash is expensive). Session tokens are random 256-bit values;
only their SHA-256 hash is stored, because a fast hash is fine for high-entropy
secrets and lets us look the session up by index.
"""

import hashlib
import secrets

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError

_hasher = PasswordHasher()  # argon2-cffi defaults to Argon2id

# Avoids look-alike characters (0/O, 1/I) so codes are easy to copy by hand.
_RECOVERY_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"


def hash_secret(plain: str) -> str:
    return _hasher.hash(plain)


def verify_secret(plain: str, hashed: str) -> bool:
    try:
        return _hasher.verify(hashed, plain)
    except (VerificationError, InvalidHashError):
        return False


def new_session_token() -> str:
    return secrets.token_urlsafe(32)


def hash_session_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def new_csrf_token() -> str:
    return secrets.token_urlsafe(24)


def new_mobile_id() -> str:
    """A login ID such as DH48291375. Uniqueness is enforced by the database."""
    return "DH" + "".join(secrets.choice("0123456789") for _ in range(8))


def new_recovery_code() -> str:
    """A code such as K7QM-9XTR-2HBD (about 60 bits of entropy)."""
    groups = ["".join(secrets.choice(_RECOVERY_ALPHABET) for _ in range(4)) for _ in range(3)]
    return "-".join(groups)


def normalize_recovery_code(code: str) -> str:
    return code.strip().upper().replace(" ", "")
