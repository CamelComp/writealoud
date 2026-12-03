# syntax=docker/dockerfile:1

# ---- build: resolve dependencies with uv ----
FROM python:3.12-slim AS build
COPY --from=ghcr.io/astral-sh/uv:0.13 /uv /usr/local/bin/uv
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never
WORKDIR /app
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev --no-install-project

# ---- runtime: just Python + venv + code ----
FROM python:3.12-slim
ENV PYTHONUNBUFFERED=1 \
    PATH="/app/.venv/bin:$PATH" \
    APP_ENV=production \
    LOG_FORMAT=json \
    PORT=8000
WORKDIR /app
RUN useradd --create-home --uid 1000 app
COPY --from=build /app/.venv /app/.venv
COPY app ./app
COPY prompts ./prompts
USER app
EXPOSE 8000
# PORT is injected by Render / Cloud Run; the 8000 default is for a local `docker run`.
CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT} --proxy-headers --forwarded-allow-ips='*'"]
