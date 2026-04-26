FROM python:3.12-slim

WORKDIR /app

ENV PIP_DEFAULT_TIMEOUT=600 \
    PIP_RETRIES=10

# Install curl for health checks
RUN apt-get update && apt-get install -y --no-install-recommends curl \
    && rm -rf /var/lib/apt/lists/*

# Layer 1: install the heaviest deps first (litellm pulls tokenizers, huggingface_hub, etc.)
# Cached as a separate layer so retries don't re-download them
RUN --mount=type=cache,target=/root/.cache/pip \
    pip install \
      "litellm>=1.40.0" \
      "langgraph>=0.2.0" \
      "langchain-core>=0.3.0"

# Layer 2: install the rest of the application dependencies
COPY pyproject.toml ./
RUN --mount=type=cache,target=/root/.cache/pip \
    pip install -e .

COPY . .

EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--no-access-log", "--reload"]
