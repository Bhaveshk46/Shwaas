# syntax=docker/dockerfile:1.7
# Multi-stage minimal, non-root, read-only compatible FastAPI image
FROM python:3.12-slim AS builder

WORKDIR /build
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

COPY requirements.txt .
# Strip dev/test/lint packages from the production runtime wheelhouse
RUN grep -vE '^(pytest|ruff|mypy|pip-audit)' requirements.txt > requirements-prod.txt && \
    python -m venv /opt/venv && \
    /opt/venv/bin/pip install --upgrade pip "setuptools>=78.1.1" && \
    /opt/venv/bin/pip install -r requirements-prod.txt

FROM python:3.12-slim AS runtime

WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PATH="/opt/venv/bin:$PATH" \
    ENVIRONMENT=production \
    DEBUG=false

# Apply OS security patches, strip unused setuptools/ensurepip, and create non-root user
RUN apt-get update && \
    apt-get upgrade -y --no-install-recommends && \
    rm -rf /var/lib/apt/lists/* && \
    rm -rf /usr/local/lib/python3.12/ensurepip /usr/local/lib/python3.12/site-packages/setuptools* && \
    groupadd --gid 10001 appgroup && \
    useradd --uid 10001 --gid appgroup --shell /sbin/nologin --create-home appuser && \
    mkdir -p /app/data/uploads && \
    chown -R appuser:appgroup /app/data

COPY --from=builder /opt/venv /opt/venv
# Remove runtime package-manager tooling and pip's bundled vendor SBOM (which carries phantom setuptools 70.3.0 metadata)
RUN rm -rf /opt/venv/bin/pip* /usr/local/bin/pip* && \
    find / -xdev \( -iname "*setuptools*" -o -iname "*ensurepip*" -o -iname "*.cdx.json" -o -path "*/site-packages/pip*" \) -exec rm -rf {} + 2>/dev/null || true
COPY --chown=appuser:appgroup app ./app

USER appuser
EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/ready', timeout=3)" || exit 1

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--no-access-log"]
