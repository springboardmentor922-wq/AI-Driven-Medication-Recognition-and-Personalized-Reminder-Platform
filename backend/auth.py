import base64
import hashlib
import hmac
import json
import os
import time
from functools import wraps
from flask import jsonify, request
from werkzeug.security import check_password_hash, generate_password_hash
from database import SessionLocal
from models import User

JWT_SECRET = os.environ.get("PILLSYNC_JWT_SECRET", "pillsync-dev-signing-key-change-in-prod")
JWT_EXPIRY_SECONDS = 60 * 60 * 24 * 7  # 7 days


def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(data: str) -> bytes:
    padding = "=" * (-len(data) % 4)
    return base64.urlsafe_b64decode(data + padding)


def hash_password(password: str) -> str:
    return generate_password_hash(password, method="pbkdf2:sha256")


def verify_password(password: str, password_hash: str) -> bool:
    return check_password_hash(password_hash, password)


def create_access_token(user: User) -> str:
    header = _b64url_encode(json.dumps({"alg": "HS256", "typ": "JWT"}).encode("utf-8"))
    now = int(time.time())
    payload = _b64url_encode(
        json.dumps(
            {
                "sub": str(user.id),
                "email": user.email,
                "role": user.role,
                "name": user.name,
                "iat": now,
                "exp": now + JWT_EXPIRY_SECONDS,
            }
        ).encode("utf-8")
    )
    signing_input = f"{header}.{payload}".encode("ascii")
    signature = hmac.new(JWT_SECRET.encode("utf-8"), signing_input, hashlib.sha256).digest()
    return f"{header}.{payload}.{_b64url_encode(signature)}"


def decode_access_token(token: str):
    try:
        parts = token.split(".")
        if len(parts) != 3:
            return None
        header_b64, payload_b64, sig_b64 = parts
        signing_input = f"{header_b64}.{payload_b64}".encode("ascii")
        expected_sig = hmac.new(JWT_SECRET.encode("utf-8"), signing_input, hashlib.sha256).digest()
        provided_sig = _b64url_decode(sig_b64)
        if not hmac.compare_digest(expected_sig, provided_sig):
            return None
        payload = json.loads(_b64url_decode(payload_b64).decode("utf-8"))
        if payload.get("exp", 0) < int(time.time()):
            return None
        return payload
    except Exception:
        return None


def require_auth(roles=None):
    def decorator(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            auth_header = request.headers.get("Authorization", "")
            if not auth_header.startswith("Bearer "):
                return jsonify({"error": "Authentication required"}), 401
            token = auth_header[7:].strip()
            payload = decode_access_token(token)
            if not payload:
                return jsonify({"error": "Invalid or expired session token"}), 401

            db = SessionLocal()
            try:
                user = db.query(User).filter(User.id == int(payload["sub"])).first()
                if not user or not user.is_active:
                    return jsonify({"error": "User account not found or inactive"}), 401
                if roles and user.role not in roles:
                    return jsonify({"error": "Insufficient role permissions"}), 403
                request.current_user = user
                return fn(*args, **kwargs)
            finally:
                db.close()

        return wrapper

    return decorator
