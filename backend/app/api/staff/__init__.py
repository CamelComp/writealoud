"""The research team's routes, all under /staff and each behind a permission (api/access.py)."""

from fastapi import APIRouter, Depends, Response

from app.api.staff import access_log, costs, exports, groups, overview, study, team


def _no_store(response: Response) -> None:
    """Nothing about participants stays in a browser's cache, which others may use."""
    response.headers["Cache-Control"] = "no-store"


router = APIRouter(prefix="/staff", dependencies=[Depends(_no_store)])
router.include_router(overview.router)
router.include_router(study.router)
router.include_router(exports.router)
router.include_router(groups.router)
router.include_router(costs.router)
router.include_router(team.router)
router.include_router(access_log.router)
