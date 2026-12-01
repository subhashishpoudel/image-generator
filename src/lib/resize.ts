const API = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000").replace(/\/$/, "");

export type Fmt = "JPEG" | "PNG" | "WEBP";
export type Opts = {
  width: number; // 0 = not set
  height: number; // 0 = not set
  keepRatio: boolean;
  allowUpscale: boolean;
  fmt: Fmt;
  quality: number;
};
export type Out = {
  blob: Blob;
  totalMs: number; // what the user actually waits
  w: number;
  h: number;
  notes: [string, string][];
};

const MAX_SIDE = 8000;
const MAX_OUTPUT_PIXELS = 40_000_000;

/** Same rules as target_size() in python-api/processing.py. */
export function targetSize(w: number, h: number, o: Opts): [number, number] {
  if (!o.width && !o.height) return [w, h];
  const round = (x: number) => Math.max(1, Math.round(x));
  if (o.keepRatio) {
    let scale = Math.min(
      o.width ? o.width / w : Infinity,
      o.height ? o.height / h : Infinity,
    );
    if (!o.allowUpscale) scale = Math.min(scale, 1);
    return [round(w * scale), round(h * scale)];
  }
  const outW = o.width || w;
  const outH = o.height || h;
  return o.allowUpscale ? [outW, outH] : [Math.min(outW, w), Math.min(outH, h)];
}

/* ---------- SERVER: Python (Pillow) ---------- */
export async function runServer(file: File, o: Opts): Promise<Out> {
  const t0 = performance.now();
  const fd = new FormData();
  fd.append("file", file);
  fd.append("width", String(o.width));
  fd.append("height", String(o.height));
  fd.append("keep_ratio", String(o.keepRatio));
  fd.append("allow_upscale", String(o.allowUpscale));
  fd.append("fmt", o.fmt);
  fd.append("quality", String(o.quality));

  let res: Response;
  try {
    res = await fetch(`${API}/resize`, { method: "POST", body: fd });
  } catch {
    throw new Error(`Cannot reach the server at ${API}. It may be off or still waking up.`);
  }
  if (!res.ok) {
    const e = await res.json().catch(() => null);
    const detail = typeof e?.detail === "string" ? e.detail : `request failed (${res.status})`;
    throw new Error(`Server: ${detail}`);
  }
  const blob = await res.blob();
  const totalMs = performance.now() - t0;
  const s = JSON.parse(res.headers.get("X-Stats") ?? "{}");

  const notes: [string, string][] = [
    ["Python compute time", `${s.total_ms} ms`],
    ["Network and waiting", `${Math.max(0, Math.round(totalMs - s.total_ms))} ms`],
    ["Server peak memory (since start)", s.peak_rss_mb != null ? `${s.peak_rss_mb} MB` : "n/a"],
  ];
  for (const [k, v] of Object.entries(s.steps_ms ?? {})) notes.push([`Step: ${k}`, `${v} ms`]);

  return {
    blob,
    totalMs,
    w: s.output_px?.[0] ?? 0,
    h: s.output_px?.[1] ?? 0,
    notes,
  };
}

/* ---------- BROWSER: Canvas, on the user's device ---------- */
export async function runBrowser(file: File, o: Opts): Promise<Out> {
  const t0 = performance.now();
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => {
    throw new Error("Browser: that file is not a readable image");
  });
  const canvas = document.createElement("canvas");
  try {
    const [w, h] = targetSize(bmp.width, bmp.height, o);
    if (Math.max(w, h) > MAX_SIDE || w * h > MAX_OUTPUT_PIXELS) {
      throw new Error(`Browser: output ${w} x ${h} is too large`);
    }
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Browser: canvas is not available");
    ctx.imageSmoothingQuality = "high";
    if (o.fmt === "JPEG") {
      ctx.fillStyle = "#fff"; // JPEG has no transparency: use white
      ctx.fillRect(0, 0, w, h);
    }
    ctx.drawImage(bmp, 0, 0, w, h);
  } finally {
    bmp.close();
  }

  const mime = `image/${o.fmt.toLowerCase()}`;
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      // Some browsers silently return PNG for formats they cannot encode.
      (b) => (b && b.type === mime ? resolve(b) : reject(new Error(`Browser: cannot save ${o.fmt}`))),
      mime,
      o.quality / 100,
    ),
  );

  return {
    blob,
    totalMs: performance.now() - t0,
    w: canvas.width,
    h: canvas.height,
    notes: [["Network", "none (stays on device)"]],
  };
}
