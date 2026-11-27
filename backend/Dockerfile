FROM python:3.13-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

COPY requirements.txt ./
RUN pip install --upgrade pip && pip install -r requirements.txt

COPY app ./app
COPY assets ./assets
COPY pyproject.toml ./

RUN groupadd --system appgroup && useradd --system --gid appgroup --home /app appuser \
    && mkdir -p /data/db /data/documents/audio /data/documents/pdfs /data/documents/exports /srv/storage/pdfs \
    && chown -R appuser:appgroup /app /data /srv/storage

USER appuser

EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
