"""Thin web wrapper. All real work lives in processing.py."""
import json
import os
import threading

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from PIL import Image, UnidentifiedImageError

from processing import MAX_SIDE, Options, process

MAX_UPLOAD = 25 * 1024 * 1024  # 25 MB; tune after measuring on Render

# One resize at a time so parallel uploads cannot run a small server out of memory.
one_at_a_time = threading.Semaphore(1)

app = FastAPI(title="Image Resize API")

# Comma-separated list, e.g. "http://localhost:3000,https://my-app.vercel.app"
origins = os.getenv("ALLOWED_ORIGINS", "http://localhost:3000").split(",")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip().rstrip("/") for o in origins],
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
    expose_headers=["X-Stats"],
)


@app.get("/health")
def health():
    return {"ok": True}


# Plain `def` (not async): FastAPI runs it in a worker thread.
@app.post("/resize")
def resize(
    file: UploadFile = File(...),
    width: int = Form(0, ge=0, le=MAX_SIDE),
    height: int = Form(0, ge=0, le=MAX_SIDE),
    keep_ratio: bool = Form(True),
    allow_upscale: bool = Form(False),
    fmt: str = Form("JPEG"),
    quality: int = Form(85, ge=1, le=100),
):
    with one_at_a_time:
        raw = file.file.read(MAX_UPLOAD + 1)
        if len(raw) > MAX_UPLOAD:
            raise HTTPException(413, f"File too large (max {MAX_UPLOAD // 1024 // 1024} MB)")
        try:
            result = process(raw, Options(width, height, keep_ratio, allow_upscale, fmt, quality))
        except UnidentifiedImageError:
            raise HTTPException(400, "That file is not a readable image")
        except Image.DecompressionBombError:
            raise HTTPException(413, "Image has too many pixels")
        except ValueError as e:
            raise HTTPException(400, str(e))
        except OSError:
            raise HTTPException(400, "The image is damaged or incomplete")

    return Response(
        content=result.data,
        media_type=result.mime,
        headers={"X-Stats": json.dumps(result.stats)},
    )
