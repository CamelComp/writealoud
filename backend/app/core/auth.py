"""Who is calling: turns a Supabase Auth access token into the current user.

People sign up and sign in with Supabase Auth, straight from the browser; the backend only checks
the token (a JWT) against the project's public keys. Signing in is optional: no token = a guest.
A token that is sent but not valid is refused rather than treated as a guest, so nobody keeps
working believing they are signed in.

Without SUPABASE_URL there is no sign-in: tokens are ignored and everyone is a guest.
"""

import asyncio
from dataclasses import dataclass
from functools import lru_cache
from typing import Annotated, Protocol
from uuid import UUID

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.config import get_settings
from app.core.logging import get_logger

log = get_logger(__name__)

# Asymmetric keys only: the older shared secret (HS256) would let the backend forge tokens.
ALGORITHMS = ["ES256", "RS256"]
AUDIENCE = "authenticated"
CLOCK_SKEW_S = 10
JWKS_CACHE_S = 600
JWKS_TIMEOUT_S = 5


@dataclass(frozen=True, slots=True)
class User:
    id: UUID


class InvalidToken(Exception):
    """The token is malformed, expired, or not from our Supabase project."""


class AuthUnavailable(Exception):
    """The public keys could not be fetched, so no token can be checked right now."""


class TokenVerifier(Protocol):
    async def verify(self, token: str) -> User: ...


class SupabaseTokenVerifier:
    def __init__(self, supabase_url: str) -> None:
        self._issuer = f"{supabase_url.strip().rstrip('/')}/auth/v1"
        self._keys = jwt.PyJWKClient(
            f"{self._issuer}/.well-known/jwks.json",
            lifespan=JWKS_CACHE_S,
            timeout=JWKS_TIMEOUT_S,
        )

    async def verify(self, token: str) -> User:
        # The key client is blocking when its cache is cold.
        return await asyncio.to_thread(self._verify, token)

    def _verify(self, token: str) -> User:
        try:
            # Checked before the key lookup, so junk never causes a request to Supabase.
            if jwt.get_unverified_header(token).get("alg") not in ALGORITHMS:
                raise InvalidToken
            claims = jwt.decode(
                token,
                self._keys.get_signing_key_from_jwt(token),
                algorithms=ALGORITHMS,
                audience=AUDIENCE,
                issuer=self._issuer,
                leeway=CLOCK_SKEW_S,
                options={"require": ["exp", "sub", "aud", "iss"]},
            )
            return User(id=UUID(claims["sub"]))
        except jwt.PyJWKClientConnectionError as exc:
            raise AuthUnavailable from exc
        except (jwt.PyJWTError, ValueError) as exc:
            raise InvalidToken from exc


@lru_cache
def get_verifier() -> TokenVerifier | None:
    """The token verifier, or None when the server runs without sign-in."""
    url = get_settings().supabase_url.strip()
    return SupabaseTokenVerifier(url) if url else None


async def user_for_token(verifier: TokenVerifier | None, token: str | None) -> User | None:
    """None = a guest. Raises `InvalidToken` or `AuthUnavailable`."""
    if verifier is None or token is None:
        return None
    try:
        return await verifier.verify(token)
    except AuthUnavailable:
        log.warning("auth_keys_unavailable")
        raise


# auto_error=False: no header is a guest, not an error.
_bearer = HTTPBearer(auto_error=False, description="Supabase Auth access token")


async def optional_user(
    verifier: Annotated[TokenVerifier | None, Depends(get_verifier)],
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)],
) -> User | None:
    try:
        return await user_for_token(verifier, credentials.credentials if credentials else None)
    except InvalidToken as exc:
        raise HTTPException(
            status.HTTP_401_UNAUTHORIZED, "unauthorized", headers={"WWW-Authenticate": "Bearer"}
        ) from exc
    except AuthUnavailable as exc:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "auth_unavailable") from exc


OptionalUser = Annotated[User | None, Depends(optional_user)]


async def current_user(user: OptionalUser) -> User:
    if user is None:
        raise HTTPException(
            status.HTTP_401_UNAUTHORIZED, "unauthorized", headers={"WWW-Authenticate": "Bearer"}
        )
    return user


CurrentUser = Annotated[User, Depends(current_user)]
