"""Run:  python benchmark.py
Shows how resize time and memory grow with image size (no web server needed)."""
import io
import json
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image


def make(w, h):
    # Gradient + noise so JPEG size looks like a real photo, not a blank image
    rng = np.random.default_rng(1)
    base = np.tile(np.linspace(0, 255, w, dtype=np.float32), (h, 1))
    a = np.stack([base, base[::-1], 255 - base], -1) + rng.normal(0, 18, (h, w, 3))
    buf = io.BytesIO()
    Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save(buf, "JPEG", quality=90)
    return buf.getvalue()


if __name__ == "__main__":
    # Each size runs in a fresh process so peak memory is not polluted.
    # Peak memory shows None on Windows.
    print(f"{'size':>11} {'in MB':>6} {'total ms':>9} {'peak MB':>8}   steps (ms)")
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp) / "in.jpg"
        for w, h in [(1000, 750), (2000, 1500), (4000, 3000), (6000, 4000), (8000, 6000)]:
            path.write_bytes(make(w, h))
            code = ("import sys,json;from processing import *;"
                    "print(json.dumps(process(open(sys.argv[1],'rb').read(),Options()).stats))")
            out = subprocess.run([sys.executable, "-c", code, str(path)],
                                 capture_output=True, text=True, check=True).stdout
            s = json.loads(out)
            print(f"{w}x{h:<6} {s['input_bytes']/1e6:6.1f} {s['total_ms']:9.0f} "
                  f"{str(s['peak_rss_mb']):>8}   {s['steps_ms']}")
