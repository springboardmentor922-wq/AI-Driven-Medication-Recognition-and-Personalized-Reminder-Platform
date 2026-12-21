import base64
from datetime import datetime, timedelta, timezone
import hashlib
import secrets
from urllib.parse import urlencode, urlparse

from fastapi import HTTPException, status
import jwt
from jwt import PyJWKClient
import requests

from app.core.config import get_settings

GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"
GOOGLE_JWKS_URL = "https://www.googleapis.com/oauth2/v3/certs"
ALLOWED_PORTAL_ROLES = {"patient", "caregiver", "admin"}

_jwks_client: PyJWKClient | None = None


def _get_jwks_client() -> PyJWKClient:
    global _jwks_client
    if _jwks_client is None:
        _jwks_client = PyJWKClient(GOOGLE_JWKS_URL)
    return _jwks_client


def get_google_oauth_missing_config() -> list[str]:
    settings = get_settings()
    missing = []
    if not settings.GOOGLE_CLIENT_ID.strip():
        missing.append("GOOGLE_CLIENT_ID")
    if not settings.GOOGLE_CLIENT_SECRET.strip():
        missing.append("GOOGLE_CLIENT_SECRET")
    return missing


def resolve_google_redirect_uri(requested_redirect_uri: str | None = None) -> str:
    settings = get_settings()
    if settings.GOOGLE_REDIRECT_URI.strip():
        return settings.GOOGLE_REDIRECT_URI.strip()

    if requested_redirect_uri:
        parsed = urlparse(requested_redirect_uri)
        origin = f"{parsed.scheme}://{parsed.netloc}"
        allowed_origins = set(settings.CORS_ORIGINS) | {settings.FRONTEND_URL.rstrip("/")}
        if origin in allowed_origins and parsed.path == "/auth/google/callback":
            return requested_redirect_uri

    return f"{settings.FRONTEND_URL.rstrip('/')}/auth/google/callback"


def build_google_authorize_url(
    portal_role: str, requested_redirect_uri: str | None = None
) -> dict[str, str]:
    if portal_role not in ALLOWED_PORTAL_ROLES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid login portal role.",
        )

    missing = get_google_oauth_missing_config()
    if missing:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=(
                "Google OAuth 2.0 is not configured on the server. "
                f"Missing environment variable(s): {', '.join(missing)}. "
                "Set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, and GOOGLE_REDIRECT_URI in backend/.env."
            ),
        )

    settings = get_settings()
    redirect_uri = resolve_google_redirect_uri(requested_redirect_uri)
    nonce = secrets.token_urlsafe(24)
    code_verifier = secrets.token_urlsafe(48)
    challenge_digest = hashlib.sha256(code_verifier.encode("ascii")).digest()
    code_challenge = base64.urlsafe_b64encode(challenge_digest).rstrip(b"=").decode("ascii")

    now = datetime.now(timezone.utc)
    state_payload = {
        "type": "google_oauth_state",
        "portal_role": portal_role,
        "nonce": nonce,
        "code_verifier": code_verifier,
        "redirect_uri": redirect_uri,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=10)).timestamp()),
    }
    state_token = jwt.encode(state_payload, settings.SECRET_KEY, algorithm=settings.ALGORITHM)

    params = {
        "client_id": settings.GOOGLE_CLIENT_ID.strip(),
        "redirect_uri": redirect_uri,
        "response_type": "code",
        "scope": "openid email profile",
        "state": state_token,
        "nonce": nonce,
        "code_challenge": code_challenge,
        "code_challenge_method": "S256",
        "prompt": "select_account",
        "access_type": "online",
    }
    return {
        "auth_url": f"{GOOGLE_AUTH_URL}?{urlencode(params)}",
        "redirect_uri": redirect_uri,
    }


def verify_google_state(state_token: str) -> dict:
    settings = get_settings()
    try:
        payload = jwt.decode(
            state_token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM]
        )
    except jwt.ExpiredSignatureError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Google sign-in session expired. Please try again.",
        ) from exc
    except jwt.InvalidTokenError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid Google OAuth state parameter.",
        ) from exc

    if payload.get("type") != "google_oauth_state" or payload.get("portal_role") not in ALLOWED_PORTAL_ROLES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid Google OAuth state payload.",
        )
    return payload


def verify_google_id_token(id_token: str, expected_nonce: str | None = None) -> dict:
    settings = get_settings()
    client_id = settings.GOOGLE_CLIENT_ID.strip()
    if not client_id:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="GOOGLE_CLIENT_ID is not configured on the server.",
        )

    try:
        signing_key = _get_jwks_client().get_signing_key_from_jwt(id_token)
        claims = jwt.decode(
            id_token,
            signing_key.key,
            algorithms=["RS256"],
            audience=client_id,
            issuer=["https://accounts.google.com", "accounts.google.com"],
        )
    except jwt.ExpiredSignatureError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Google identity token has expired.",
        ) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Failed to validate Google identity token.",
        ) from exc

    if expected_nonce and claims.get("nonce") != expected_nonce:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Google identity token nonce mismatch.",
        )
    if not claims.get("email") or not claims.get("email_verified"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Google account email is not verified.",
        )

    return {
        "sub": str(claims["sub"]),
        "email": str(claims["email"]).lower(),
        "name": claims.get("name") or str(claims["email"]).split("@")[0],
    }


def exchange_google_code_and_verify(code: str, state_payload: dict) -> dict:
    missing = get_google_oauth_missing_config()
    if missing:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Google OAuth 2.0 is not configured. Missing: {', '.join(missing)}.",
        )

    settings = get_settings()
    try:
        token_resp = requests.post(
            GOOGLE_TOKEN_URL,
            data={
                "code": code,
                "client_id": settings.GOOGLE_CLIENT_ID.strip(),
                "client_secret": settings.GOOGLE_CLIENT_SECRET.strip(),
                "redirect_uri": state_payload["redirect_uri"],
                "code_verifier": state_payload["code_verifier"],
                "grant_type": "authorization_code",
            },
            timeout=10,
        )
    except requests.RequestException as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Could not reach Google OAuth token endpoint.",
        ) from exc

    if token_resp.status_code != 200:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Google authorization code exchange failed or expired.",
        )

    token_data = token_resp.json()
    id_token = token_data.get("id_token")
    if not id_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Google did not return an OpenID Connect id_token.",
        )

    return verify_google_id_token(id_token, expected_nonce=state_payload.get("nonce"))
