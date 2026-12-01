/* Exports frame by frame with Mediabunny (WebCodecs), so memory stays low. */
import {
  ALL_FORMATS, AudioSample, AudioSampleSink, AudioSampleSource, BlobSource, BufferTarget, Input,
  Mp4OutputFormat, Output, QUALITY_HIGH, StreamTarget, VideoSample, VideoSampleSink,
  VideoSampleSource, getFirstEncodableAudioCodec, getFirstEncodableVideoCodec,
  type StreamTargetChunk,
} from "mediabunny";
import { captionsAt, drawCaption, outputSize, totalLength, type Caption, type Range, type Rect } from "./video-edit";

/** The part of the browser's FileSystemWritableFileStream that we use. */
export type DiskFile = {
  write(chunk: StreamTargetChunk): Promise<void>;
  close(): Promise<void>;
  abort(): Promise<void>;
};

export type Job = {
  file: File;
  ranges: Range[];
  crop: Rect;
  maxShort: number;
  captions: Caption[];
  disk: DiskFile | null; // null = keep the result in memory
  signal: AbortSignal;
  onProgress: (done: number) => void; // 0..1
};
export type ExportResult = { blob: Blob | null; codecs: string; size: [number, number] };

export async function exportVideo(job: Job): Promise<ExportResult> {
  const { file, ranges, crop, captions, disk, signal } = job;
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  let output: Output | null = null;
  let failed = false;
  try {
    const videoTrack = await input.getPrimaryVideoTrack();
    if (!videoTrack || !(await videoTrack.canDecode())) {
      throw new Error("This browser cannot read the video track. Try an H.264 MP4 in Chrome or Edge.");
    }
    const audioTrack = await input.getPrimaryAudioTrack();
    if (audioTrack && !(await audioTrack.canDecode())) {
      throw new Error("This browser cannot read the audio track, so export was stopped to avoid a silent video.");
    }

    const [w, h] = outputSize(crop, job.maxShort);
    const videoCodec = await getFirstEncodableVideoCodec(["avc", "vp9", "av1"], { width: w, height: h });
    if (!videoCodec) throw new Error("This browser cannot create video. Try the latest Chrome or Edge.");
    let audioCodec: "aac" | "opus" | null = null;
    if (audioTrack) {
      audioCodec = (await getFirstEncodableAudioCodec(["aac", "opus"], {
        numberOfChannels: await audioTrack.getNumberOfChannels(),
        sampleRate: await audioTrack.getSampleRate(),
      })) as "aac" | "opus" | null;
      if (!audioCodec) throw new Error("This browser cannot save the audio, so export was stopped.");
    }

    const memory = new BufferTarget();
    const target = disk
      ? new StreamTarget(
          new WritableStream<StreamTargetChunk>({
            write: (chunk) => disk.write(chunk),
            // Closing saves the file, so never do it after a cancel or an error.
            close: async () => {
              if (!failed) await disk.close();
            },
          }),
          { chunked: true },
        )
      : memory;
    output = new Output({
      format: new Mp4OutputFormat({ fastStart: disk ? false : "in-memory" }),
      target,
    });
    const videoOut = new VideoSampleSource({ codec: videoCodec, bitrate: QUALITY_HIGH, keyFrameInterval: 2 });
    output.addVideoTrack(videoOut);
    const audioOut = audioCodec ? new AudioSampleSource({ codec: audioCodec, bitrate: QUALITY_HIGH }) : null;
    if (audioOut) output.addAudioTrack(audioOut);
    await output.start();

    const canvas = new OffscreenCanvas(w, h);
    const ctx = canvas.getContext("2d", { alpha: false })!;
    const videoSink = new VideoSampleSink(videoTrack);
    const audioSink = audioTrack ? new AudioSampleSink(audioTrack) : null;
    const total = totalLength(ranges);
    let offset = 0;
    let reported = 0;

    for (const range of ranges) {
      const length = range.end - range.start;
      const frames = videoSink.samples(range.start, range.end);
      const sounds = audioSink?.samples(range.start, range.end);
      try {
        let frame = (await frames.next()).value || null;
        let sound = (await sounds?.next())?.value || null;

        // Always handle whichever comes first, so video and audio are written together.
        while (frame || sound) {
          if (signal.aborted) {
            frame?.close();
            sound?.close();
            throw new DOMException("Export cancelled", "AbortError");
          }
          if (frame && (!sound || frame.timestamp <= sound.timestamp)) {
            const from = Math.max(frame.timestamp, range.start);
            const to = Math.min(frame.timestamp + frame.duration, range.end);
            if (to > from) {
              ctx.fillStyle = "#000";
              ctx.fillRect(0, 0, w, h);
              frame.draw(ctx, crop.x, crop.y, crop.w, crop.h, 0, 0, w, h);
              const text = captionsAt(captions, from);
              if (text) drawCaption(ctx, text, w, h);
              const edited = new VideoSample(canvas, {
                timestamp: offset + from - range.start,
                duration: to - from,
              });
              await videoOut.add(edited); // waits when the encoder is busy
              edited.close();
              const done = (offset + to - range.start) / total;
              if (done - reported >= 0.005) job.onProgress((reported = done));
            }
            frame.close();
            frame = (await frames.next()).value || null;
          } else if (sound) {
            await addSound(audioOut!, sound, range, offset);
            sound = (await sounds!.next()).value || null;
          }
        }
      } finally {
        await frames.return();
        await sounds?.return();
      }
      offset += length;
    }

    await output.finalize();
    job.onProgress(1);
    return {
      blob: disk ? null : new Blob([memory.buffer!], { type: "video/mp4" }),
      codecs: `${videoCodec === "avc" ? "H.264" : videoCodec.toUpperCase()}${audioCodec ? ` + ${audioCodec.toUpperCase()}` : ", no audio"}`,
      size: [w, h],
    };
  } catch (err) {
    failed = true;
    await disk?.abort().catch(() => {}); // throw the partial file away first
    await output?.cancel().catch(() => {});
    throw err;
  } finally {
    input.dispose();
  }
}

/** Cuts a piece of audio to the range, moves it to its new time and saves it. */
async function addSound(out: AudioSampleSource, sound: AudioSample, range: Range, offset: number) {
  const rate = sound.sampleRate;
  const first = Math.max(0, Math.round((range.start - sound.timestamp) * rate));
  const last = Math.min(sound.numberOfFrames, Math.round((range.end - sound.timestamp) * rate));
  if (last > first) {
    const whole = first === 0 && last === sound.numberOfFrames;
    const piece = whole ? sound : sound.trim(first, last);
    piece.setTimestamp(Math.max(0, offset + sound.timestamp + first / rate - range.start));
    await out.add(piece);
    if (!whole) piece.close();
  }
  sound.close();
}
