/* Runs Kokoro off the main thread so the page stays responsive. */
import { env } from "@huggingface/transformers";
import { KokoroTTS, TextSplitterStream, type GenerateOptions } from "kokoro-js";

const MODEL_ID = "onnx-community/Kokoro-82M-v1.0-ONNX";

// Load the model from our own site (public/models), not from Hugging Face.
env.allowLocalModels = true;
env.allowRemoteModels = false;
env.localModelPath = "/models/";

// kokoro-js has the voice address hard-coded, so redirect those requests too.
const HF_VOICES = `https://huggingface.co/${MODEL_ID}/resolve/main/voices/`;
const LOCAL_VOICES = `${self.location.origin}/models/${MODEL_ID}/voices/`;
const realFetch = self.fetch.bind(self);
self.fetch = async (input, init) => {
  if (typeof input !== "string" || !input.startsWith(HF_VOICES)) return realFetch(input, init);
  const res = await realFetch(input.replace(HF_VOICES, LOCAL_VOICES), init);
  // Throw so that a missing file is never cached as a voice.
  if (!res.ok) throw new Error(`Voice file missing in public/models (${res.status})`);
  return res;
};

export type Request = { text: string; voice: string; speed: number };
export type Reply =
  | { type: "download"; loaded: number; total: number }
  | { type: "ready"; loadMs: number }
  | { type: "chunk"; done: number; samples: Float32Array; rate: number }
  | { type: "done"; genMs: number }
  | { type: "error"; message: string };

const send = (m: Reply) => self.postMessage(m);
let model: Promise<KokoroTTS> | null = null;

function load() {
  if (model) return model;
  const files = new Map<string, [number, number]>();
  model = KokoroTTS.from_pretrained(MODEL_ID, {
    device: "wasm",
    dtype: "q8", // onnx/model_quantized.onnx (~92 MB)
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
  model.catch(() => (model = null)); // allow a retry after a failed download
  return model;
}

self.onmessage = async (e: MessageEvent<Request>) => {
  const { text, voice, speed } = e.data;
  try {
    let t = performance.now();
    const tts = await load();
    send({ type: "ready", loadMs: performance.now() - t });

    // One sentence at a time: the model cuts off long input.
    const splitter = new TextSplitterStream();
    splitter.push(text);
    splitter.close();

    t = performance.now();
    let done = 0;
    for await (const part of tts.stream(splitter, { voice: voice as GenerateOptions["voice"], speed })) {
      const { audio: samples, sampling_rate: rate } = part.audio;
      send({ type: "chunk", done: ++done, samples, rate });
    }
    send({ type: "done", genMs: performance.now() - t });
  } catch (err) {
    send({ type: "error", message: err instanceof Error ? err.message : String(err) });
  }
};
