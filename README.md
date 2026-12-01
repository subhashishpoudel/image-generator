# Image Resize + Text to Speech

- `/`      home page with the three tools
- `/video` video editor and auto captions
- `/image` resize: Python (FastAPI + Pillow) server, or in the browser
- `/tts` Kokoro-82M voice, runs fully in the browser (English only)

## Run locally (Windows PowerShell)

UI (this alone is enough for `/tts` and browser resize):

    cd C:\next.js
    npm install
    npm run dev

API (second terminal, for server resize):

    cd C:\next.js\python-api
    python -m venv venv
    .\venv\Scripts\python -m pip install -r requirements.txt
    .\venv\Scripts\python -m uvicorn main:app --reload --port 8000

Open http://localhost:3000. If PowerShell blocks `npm`, use `npm.cmd`.

## Deploy

API on Render (Web Service):
- Root directory: `python-api`
- Build command: `pip install -r requirements.txt`
- Start command: `uvicorn main:app --host 0.0.0.0 --port $PORT`
- Health check path: `/health`
- Environment: `ALLOWED_ORIGINS` = your UI address

UI (for example on Vercel):
- Environment: `NEXT_PUBLIC_API_URL` = your Render URL (set before building)

## Measure the bottleneck

`python benchmark.py` (in `python-api`) for compute and memory.
"Compare both" in the UI for real waiting time.
