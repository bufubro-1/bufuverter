FROM python:3.13-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*
RUN useradd --create-home app
USER app
# The user owns this venv, so server.py can update yt-dlp while the container runs.
ENV PATH=/home/app/venv/bin:$PATH PYTHONUNBUFFERED=1
RUN python -m venv /home/app/venv && pip install --no-cache-dir "yt-dlp[default,deno]"
COPY server.py /home/app/
CMD ["python", "/home/app/server.py"]
