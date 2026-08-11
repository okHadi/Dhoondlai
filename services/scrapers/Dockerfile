FROM python:3.12-slim

WORKDIR /app
COPY pyproject.toml requirements.txt ./
COPY src ./src

ENV PYTHONPATH=/app/src
CMD ["python", "-m", "scraper_runner", "--vendor", "example", "--dry-run"]
