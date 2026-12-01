/* Helpers for auto captions. Pure functions: audio is mono, times are in seconds. */
export const RATE = 16000; // Whisper expects 16 kHz
export type Piece = { start: number; end: number; text: string };

/**
 * Splits audio into windows of at most 30 s. Each cut is made at the quietest
 * moment in the last 8 s, so words are rarely cut and nothing is transcribed twice.
 */
export function splitAudio(audio: Float32Array, rate = RATE): [number, number][] {
  const max = 30 * rate;
  const step = Math.round(rate * 0.2);
  const out: [number, number][] = [];
  let from = 0;
  while (audio.length - from > max) {
    let best = from + max;
    let quietest = Infinity;
    for (let at = from + max - 8 * rate; at + step <= from + max; at += step) {
      const level = loudness(audio, at, at + step);
      if (level < quietest) {
        quietest = level;
        best = at + Math.floor(step / 2);
      }
    }
    out.push([from, best]);
    from = best;
  }
  if (audio.length > from) out.push([from, audio.length]);
  return out;
}

export function loudness(audio: Float32Array, from = 0, to = audio.length) {
  let sum = 0;
  for (let i = from; i < to; i++) sum += audio[i] * audio[i];
  return Math.sqrt(sum / Math.max(1, to - from));
}

/** Breaks a long sentence into short captions. Their timing is estimated from text length. */
export function shortCaptions(p: Piece, maxChars = 70): Piece[] {
  const words = p.text.trim().split(/\s+/).filter(Boolean);
  if (!words.length || p.end <= p.start) return [];
  const total = words.join(" ").length;
  const parts = Math.ceil(total / maxChars);
  const target = total / parts;
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (line && (next.length > maxChars || (line.length >= target && lines.length < parts - 1))) {
      lines.push(line);
      line = w;
    } else line = next;
  }
  lines.push(line);

  const chars = lines.reduce((s, l) => s + l.length, 0);
  let at = p.start;
  return lines.map((text) => {
    const start = at;
    at += ((p.end - p.start) * text.length) / chars;
    return { start, end: at, text };
  });
}
