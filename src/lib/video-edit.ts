/* Edit rules shared by the preview, the SRT file and the export. All times are in seconds. */
export type Range = { start: number; end: number };
export type Caption = Range & { id: number; text: string }; // times in the ORIGINAL video
export type Rect = { x: number; y: number; w: number; h: number };

/** What stays: the trimmed area minus every removed part. */
export function keptRanges(trim: Range, cuts: Range[]): Range[] {
  const out: Range[] = [];
  let at = trim.start;
  for (const c of [...cuts].sort((a, b) => a.start - b.start)) {
    if (c.end <= at || c.start >= trim.end) continue;
    if (c.start > at) out.push({ start: at, end: c.start });
    at = Math.max(at, c.end);
  }
  if (at < trim.end) out.push({ start: at, end: trim.end });
  return out.filter((r) => r.end - r.start > 0.05);
}

export const totalLength = (ranges: Range[]) => ranges.reduce((s, r) => s + r.end - r.start, 0);

/** Largest area with the wanted shape. px and py (0..1) move it. ratio 0 = original shape. */
export function cropRect(w: number, h: number, ratio: number, px: number, py: number): Rect {
  if (!ratio) return { x: 0, y: 0, w, h };
  const cw = Math.min(w, h * ratio);
  const ch = Math.min(h, w / ratio);
  return { x: (w - cw) * px, y: (h - ch) * py, w: cw, h: ch };
}

/** Output size: shorter side at most maxShort, never enlarged, always even. */
export function outputSize(crop: Rect, maxShort: number): [number, number] {
  const scale = Math.min(1, maxShort / Math.min(crop.w, crop.h));
  const even = (n: number) => Math.max(2, Math.floor((n * scale) / 2 + 1e-6) * 2);
  return [even(crop.w), even(crop.h)];
}

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export function drawCaption(ctx: Ctx, text: string, w: number, h: number) {
  const size = Math.max(12, Math.round(Math.min(w, h) * 0.055));
  ctx.font = `bold ${size}px sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "bottom";
  ctx.lineJoin = "round";
  ctx.lineWidth = size / 5;
  ctx.strokeStyle = "#000";
  ctx.fillStyle = "#fff";

  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(next).width > w * 0.9) {
        lines.push(line);
        line = word;
      } else line = next;
    }
    if (line) lines.push(line);
  }
  let y = h * 0.9 - (lines.length - 1) * size * 1.25;
  for (const line of lines) {
    ctx.strokeText(line, w / 2, y, w * 0.95);
    ctx.fillText(line, w / 2, y, w * 0.95);
    y += size * 1.25;
  }
}

export const captionsAt = (captions: Caption[], t: number) =>
  captions.filter((c) => c.text.trim() && t >= c.start && t < c.end).map((c) => c.text).join("\n");

function stamp(t: number) {
  const ms = Math.round(t * 1000);
  const p = (n: number, len = 2) => String(n).padStart(len, "0");
  return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`;
}

/** SRT timed to match the EDITED video (removed parts shift the captions). */
export function toSrt(captions: Caption[], ranges: Range[]): string {
  const items: Caption[] = [];
  for (const c of captions) {
    if (!c.text.trim()) continue;
    let offset = 0;
    let first: number | null = null;
    let last = 0;
    for (const r of ranges) {
      const start = Math.max(c.start, r.start);
      const end = Math.min(c.end, r.end);
      if (end > start) {
        first ??= offset + start - r.start;
        last = offset + end - r.start;
      }
      offset += r.end - r.start;
    }
    if (first !== null) items.push({ ...c, start: first, end: last });
  }
  return items
    .sort((a, b) => a.start - b.start)
    // A blank line ends an SRT entry, so blank lines inside the text are removed.
    .map((c, i) => `${i + 1}\n${stamp(c.start)} --> ${stamp(c.end)}\n${c.text.trim().replace(/\n\s*\n/g, "\n")}\n`)
    .join("\n");
}
