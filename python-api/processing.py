"""Core resize logic (Pillow). No web code here, so it can be tested alone."""
import io
import math
import time
from dataclasses import dataclass, field

from PIL import Image, ImageOps

MAX_INPUT_PIXELS = 60_000_000   # refuse huge uploads (decompression bombs)
MAX_OUTPUT_PIXELS = 40_000_000  # stop upscaling from eating all the RAM
MAX_SIDE = 8000

FORMATS = {"JPEG": "image/jpeg", "PNG": "image/png", "WEBP": "image/webp"}


@dataclass
class Options:
    width: int = 1200           # 0 = not set
    height: int = 0             # 0 = not set
    keep_ratio: bool = True     # fit inside width x height without stretching
    allow_upscale: bool = False
    fmt: str = "JPEG"           # JPEG | PNG | WEBP
    quality: int = 85           # JPEG and WEBP only


@dataclass
class Result:
    data: bytes
    mime: str
    stats: dict = field(default_factory=dict)


def _round(x: float) -> int:
    return max(1, math.floor(x + 0.5))  # same rounding as the browser version


def target_size(w: int, h: int, o: Options) -> tuple[int, int]:
    """Output size for a w x h image. src/lib/resize.ts has the same rules."""
    if not o.width and not o.height:
        return w, h
    if o.keep_ratio:
        scales = []
        if o.width:
            scales.append(o.width / w)
        if o.height:
            scales.append(o.height / h)
        scale = min(scales)
        if not o.allow_upscale:
            scale = min(scale, 1.0)
        return _round(w * scale), _round(h * scale)
    out_w, out_h = o.width or w, o.height or h
    if not o.allow_upscale:
        out_w, out_h = min(out_w, w), min(out_h, h)
    return out_w, out_h


def _peak_rss_mb():
    """Peak memory of this process in MB (Linux only, e.g. Render)."""
    try:
        with open("/proc/self/status") as f:
            for line in f:
                if line.startswith("VmHWM:"):
                    return round(int(line.split()[1]) / 1024, 1)
    except OSError:
        pass
    return None


def process(raw: bytes, o: Options) -> Result:
    fmt = o.fmt.upper()
    if fmt not in FORMATS:
        raise ValueError(f"Unsupported format: {o.fmt}")

    steps = {}
    t_all = t = time.perf_counter()

    def lap(name):
        nonlocal t
        now = time.perf_counter()
        steps[name] = round((now - t) * 1000, 1)
        t = now

    img = Image.open(io.BytesIO(raw))  # reads only the header so far
    if img.width * img.height > MAX_INPUT_PIXELS:
        raise Image.DecompressionBombError("Image has too many pixels")

    # EXIF orientations 5-8 mean the photo is stored rotated by 90 degrees.
    rotated = img.getexif().get(0x0112, 1) in (5, 6, 7, 8)
    in_w, in_h = (img.height, img.width) if rotated else img.size
    out_w, out_h = target_size(in_w, in_h, o)
    if max(out_w, out_h) > MAX_SIDE or out_w * out_h > MAX_OUTPUT_PIXELS:
        raise ValueError(f"Output {out_w} x {out_h} is too large (max side {MAX_SIDE} px, 40 MP)")

    # JPEG shortcut: decode at a reduced scale when shrinking a lot.
    # Keeps at least 2x the target so quality stays high. No-op for other formats.
    want = (out_w * 2, out_h * 2)
    img.draft(None, want[::-1] if rotated else want)

    img.load()
    img = ImageOps.exif_transpose(img)
    icc = img.info.get("icc_profile")
    has_alpha = img.mode in ("RGBA", "LA", "PA") or "transparency" in img.info
    if img.mode == "CMYK":
        icc = None  # a CMYK profile is wrong for RGB pixels
    img = img.convert("RGBA" if has_alpha else "RGB")
    decoded_w, decoded_h = img.size
    lap("decode")

    if img.size != (out_w, out_h):
        img = img.resize((out_w, out_h), Image.Resampling.LANCZOS)
    lap("resize")

    if fmt == "JPEG" and img.mode == "RGBA":  # JPEG has no transparency: use white
        bg = Image.new("RGB", img.size, (255, 255, 255))
        bg.paste(img, mask=img.getchannel("A"))
        img = bg

    buf = io.BytesIO()
    kw = {"quality": o.quality} if fmt != "PNG" else {}
    if icc:
        kw["icc_profile"] = icc  # keep colours of wide-gamut phone photos
    img.save(buf, fmt, **kw)
    data = buf.getvalue()
    lap("encode")

    stats = {
        "input_px": [in_w, in_h],
        "output_px": [out_w, out_h],
        "input_bytes": len(raw),
        "output_bytes": len(data),
        "decoded_ram_mb_est": round(decoded_w * decoded_h * len(img.getbands()) / 1e6, 1),
        "steps_ms": steps,
        "total_ms": round((time.perf_counter() - t_all) * 1000, 1),
        "peak_rss_mb": _peak_rss_mb(),
    }
    return Result(data=data, mime=FORMATS[fmt], stats=stats)
