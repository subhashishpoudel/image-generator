/* Runs Whisper (English) off the main thread. The model comes from public/models. */
import { env, pipeline, type AutomaticSpeechRecognitionPipeline } from "@huggingface/transformers";
import { RATE, loudness, shortCaptions, splitAudio, type Piece } from "@/lib/speech";

const MODEL_ID = "onnx-community/whisper-base.en";

env.allowLocalModels = true;
env.allowRemoteModels = false;
env.localModelPath = "/models/";

export type Reply =
  | { type: "download"; loaded: number; total: number }
  | { type: "progress"; done: number; captions: Piece[] }
  | { type: "done" }
  | { type: "error"; message: string };

const send = (m: Reply) => self.postMessage(m);

// pipeline()'s own types are too large for TypeScript, so describe only what we use.
type Progress = { status: string; file: string; loaded: number; total: number };
const createPipeline = pipeline as unknown as (
  task: "automatic-speech-recognition",
  model: string,
  options: { device: "wasm"; dtype: "q8"; progress_callback: (p: Progress) => void },
) => Promise<AutomaticSpeechRecognitionPipeline>;

self.onmessage = async (e: MessageEvent<{ audio: Float32Array }>) => {
  try {
    const { audio } = e.data;
    const files = new Map<string, [number, number]>();
    const transcribe = await createPipeline("automatic-speech-recognition", MODEL_ID, {
      device: "wasm",
      dtype: "q8", // the *_quantized.onnx files
      progress_callback: (p) => {
        if (p.status !== "progress") return;
        files.set(p.file, [p.loaded, p.total]);
        const all = [...files.values()];
        send({
          type: "download",
          loaded: all.reduce((s, f) => s + f[0], 0),
          total: all.reduce((s, f) => s + f[1], 0),
        });
      },
    });

    send({ type: "progress", done: 0, captions: [] });
    for (const [from, to] of splitAudio(audio)) {
      const captions: Piece[] = [];
      // Skip silence: Whisper tends to invent words for it.
      if (loudness(audio, from, to) > 0.002) {
        const result = await transcribe(audio.subarray(from, to), { return_timestamps: true });
        const offset = from / RATE;
        const length = (to - from) / RATE;
        for (const c of (Array.isArray(result) ? result[0] : result).chunks ?? []) {
          const [a, b] = c.timestamp as [number, number | null];
          captions.push(
            ...shortCaptions({
              start: offset + Math.min(a, length),
              end: offset + Math.min(b ?? length, length),
              text: c.text,
            }),
          );
        }
      }
      send({ type: "progress", done: to / audio.length, captions });
    }
    send({ type: "done" });
  } catch (err) {
    send({ type: "error", message: err instanceof Error ? err.message : String(err) });
  }
};
