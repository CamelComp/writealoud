"""Measuring what a request uses of the paid services (domain/usage.py)."""

from typing import Annotated

from fastapi import Depends
from starlette.requests import HTTPConnection

from app.core.auth import User
from app.domain.usage import Meter, UsageLog
from app.domain.usage_types import Origin


def get_usage_log(connection: HTTPConnection) -> UsageLog | None:
    """None when the app runs without a database."""
    return getattr(connection.app.state, "usage", None)


OptionalUsage = Annotated[UsageLog | None, Depends(get_usage_log)]


def meter(usage: UsageLog | None, user: User | None, origin: Origin) -> Meter:
    """Guests count too, without an owner: they spend the same credits."""
    return Meter(usage, user.id if user else None, origin)
