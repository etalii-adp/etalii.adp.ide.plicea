"""The pages of the application and its JSON, each at its address."""

from pathlib import Path
from typing import Any

from atlas_load import AREAS, MODELS, area_of
from atlas_load.calendar import local
from starlette.applications import Starlette
from starlette.requests import Request
from starlette.responses import JSONResponse, Response
from starlette.routing import Mount, Route
from starlette.staticfiles import StaticFiles
from starlette.templating import Jinja2Templates

from atlas_forecast_studio.charts import outlook_chart, scores_chart, spark
from atlas_forecast_studio.studio import FLEXIBLE, HOURS, BadChoice, Choice, outlook, overview, scores_of

HERE = Path(__file__).parent
templates = Jinja2Templates(HERE / "templates")
templates.env.globals.update(areas=AREAS, local=local)


# a forecast is worked out in a thread of its own, so the pages are plain functions and the server stays free for others
def overview_page(request: Request) -> Response:
    outlooks = overview()
    return templates.TemplateResponse(
        request, "overview.html", {"outlooks": outlooks, "spark": spark, "over": sum(one.over for one in outlooks)}
    )


def area_page(request: Request) -> Response:
    area = _area(request)
    choice = Choice.of(request.query_params)
    one = outlook(area, choice)
    offered = {
        "hours": HOURS,
        "models": {id: make().name for id, make in MODELS.items()},
        "flexible": FLEXIBLE,
        "about": MODELS[choice.model]().about,
    }
    return templates.TemplateResponse(
        request, "area.html", {"one": one, "choice": choice, "offered": offered, "chart": outlook_chart(one)}
    )


def models_page(request: Request) -> Response:
    area = area_of(_area(request))
    scores = scores_of(area.id)
    about = {make().name: make().about for make in MODELS.values()}
    return templates.TemplateResponse(
        request, "models.html", {"area": area, "scores": scores, "about": about, "chart": scores_chart(scores)}
    )


def areas_json(_: Request) -> Response:
    return JSONResponse(
        [
            {"id": one.area.id, "name": one.area.name, "capacity_mw": one.plan.capacity, "status": one.status}
            for one in overview()
        ]
    )


def forecast_json(request: Request) -> Response:
    one = outlook(_area(request), Choice.of(request.query_params))
    hours: list[dict[str, Any]] = [
        {
            "time": time.isoformat(),
            "expected_mw": round(value, 3),
            "low_mw": round(float(one.forecast.low.values[at]), 3),
            "high_mw": round(float(one.forecast.high.values[at]), 3),
        }
        for at, (time, value) in enumerate(one.plan.after)
    ]
    return JSONResponse(
        {
            "area": one.area.id,
            "model": one.forecast.model,
            "capacity_mw": one.plan.capacity,
            "moved_mwh": round(one.plan.moved_mwh, 3),
            "status": one.status,
            "hours": hours,
        }
    )


def refused(request: Request, error: Exception) -> Response:
    """What cannot be shown is said in words: a choice that is none, or an area that is not there."""
    missing = isinstance(error, KeyError)
    said = str(error.args[0]) if error.args else "This cannot be shown."
    status = 404 if missing else 400
    if request.url.path.startswith("/api/"):
        return JSONResponse({"error": said}, status)
    return templates.TemplateResponse(request, "refused.html", {"said": said}, status)


def _area(request: Request) -> str:
    return area_of(str(request.path_params["area"])).id


def create_app() -> Starlette:
    return Starlette(
        routes=[
            Route("/", overview_page, name="overview"),
            Route("/areas/{area}", area_page, name="area"),
            Route("/areas/{area}/models", models_page, name="models"),
            Route("/api/areas", areas_json),
            Route("/api/areas/{area}/forecast", forecast_json, name="forecast"),
            Mount("/static", StaticFiles(directory=HERE / "static"), name="static"),
        ],
        exception_handlers={BadChoice: refused, KeyError: refused},
    )
