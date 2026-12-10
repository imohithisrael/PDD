FROM python:3.12-slim
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 AI_REQUIRE_KEY=true
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY app ./app
COPY app.py ./
COPY training ./training
COPY datasets ./datasets
COPY saved_models ./saved_models
RUN useradd --create-home appuser
USER appuser
EXPOSE 8000
HEALTHCHECK --interval=20s --timeout=5s --retries=5 CMD python -c "import os, urllib.request; urllib.request.urlopen('http://127.0.0.1:%s/health' % os.environ.get('PORT', '8000'))" || exit 1
# PORT and WEB_CONCURRENCY are set by hosts such as Render. Locally and in Docker Compose the
# defaults (port 8000, two workers) apply.
CMD ["sh", "-c", "exec gunicorn --bind 0.0.0.0:${PORT:-8000} --workers ${WEB_CONCURRENCY:-2} --timeout 60 'app:create_app()'"]
