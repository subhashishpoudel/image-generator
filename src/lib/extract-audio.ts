/* Gets one part of a video's sound as 16 kHz mono samples. */
import {
  ALL_FORMATS, BlobSource, BufferTarget, Conversion, Input, Output, WavOutputFormat,
} from "mediabunny";
import { RATE } from "./speech";

export async function extractAudio(file: File, start: number, end: number): Promise<Float32Array> {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  try {
    if (!(await input.getPrimaryAudioTrack())) throw new Error("This video has no sound.");
    const target = new BufferTarget();
    const conversion = await Conversion.init({
      input,
      output: new Output({ format: new WavOutputFormat(), target }),
      tracks: "primary",
      video: { discard: true },
      audio: { numberOfChannels: 1, sampleRate: RATE, codec: "pcm-s16" },
      trim: { start, end },
      showWarnings: false,
    });
    if (!conversion.isValid) throw new Error("This browser cannot read the sound in this video.");
    await conversion.execute();
    const context = new OfflineAudioContext(1, 1, RATE);
    const decoded = await context.decodeAudioData(target.buffer!);
    return decoded.getChannelData(0).slice();
  } finally {
    input.dispose();
  }
}
