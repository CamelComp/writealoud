"""Roles, and what each one may do. This table is the only place that decides it.

Everyone signs in the same way; the role on the person's profile makes the difference. The server
reads it from the database on every request (`app/api/access.py`), so a change applies at once.
Routes and screens ask for a permission, never for a role: moving a permission from one role to
another is a change to `PERMISSIONS` alone.

The split between researcher and administrator is a proposal the research team has yet to confirm.

A developer runs the site: they may do all an administrator may, but do not administer the study.
They are invited like the rest of the team, and removed only by another developer.
"""

from typing import Literal

Role = Literal["participant", "researcher", "admin", "developer"]

Permission = Literal[
    "choose_providers",  # pick the speech recognition and text editing services
    "view_participants",  # participants' texts, use and analyses, by code
    "export_data",  # download CSV files
    "manage_groups",  # study groups
    "view_costs",
    "manage_team",  # invite, change roles, remove
    "view_access_log",
    "recover_documents",  # the trash
    "see_examples",  # the invented study, instead of the real one
]

_RESEARCHER: frozenset[Permission] = frozenset(
    {"choose_providers", "view_participants", "export_data", "manage_groups"}
)
_ADMIN_ONLY: frozenset[Permission] = frozenset(
    {"view_costs", "manage_team", "view_access_log", "recover_documents"}
)

PERMISSIONS: dict[Role, frozenset[Permission]] = {
    "participant": frozenset(),
    "researcher": _RESEARCHER,
    "admin": _RESEARCHER | _ADMIN_ONLY,
    "developer": _RESEARCHER | _ADMIN_ONLY | {"see_examples"},
}

STAFF_ROLES: tuple[Role, ...] = tuple(role for role, may in PERMISSIONS.items() if may)
"""The research team. Their own documents are not study data."""

TEAM_MANAGERS: tuple[Role, ...] = tuple(r for r, may in PERMISSIONS.items() if "manage_team" in may)
"""There is always at least one person with one of these."""

GUEST: frozenset[Permission] = frozenset()


def views_of(role: Role) -> list[Role]:
    """The profiles below this one, highest first: the person may see the site as each does.
    Those who may do the same with the study (administrator and developer) are not below each
    other: the invented one does not count."""
    real = {each: may_do - {"see_examples"} for each, may_do in PERMISSIONS.items()}
    return [other for other in reversed(PERMISSIONS) if real[other] < real[role]]


WITHOUT_ACCOUNTS: frozenset[Permission] = frozenset({"choose_providers"})
"""On a server without sign-in or without a database nobody has a role and there is no study to
protect: anyone may try the services, as in development."""


def may(role: Role, permission: Permission) -> bool:
    return permission in PERMISSIONS[role]
