# DrishtiVani PaddleOCR service (deployed as a Hugging Face Docker Space)
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PADDLE_PDX_DISABLE_MODEL_SOURCE_CHECK=True

# Native libraries needed by PaddlePaddle (OpenMP) and OpenCV
RUN apt-get update \
    && apt-get install -y --no-install-recommends libgomp1 libgl1 libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*

# Hugging Face Spaces run containers as uid 1000; give it a writable home for Paddle caches
RUN useradd -m -u 1000 user
ENV HOME=/home/user

WORKDIR /app
COPY requirements.txt .
RUN pip install -r requirements.txt

COPY download_models.py app.py ./
# Bake the Hugging Face PaddleOCR weights into the image so nothing downloads at boot
RUN python download_models.py && chown -R user:user /app

USER user
EXPOSE 7860
CMD ["sh", "-c", "uvicorn app:app --host 0.0.0.0 --port ${PORT:-7860}"]
