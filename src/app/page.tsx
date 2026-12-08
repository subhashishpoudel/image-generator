"use client";

import { useState } from "react";
import Billboard from "@/components/Billboard";
import Marquee from "@/components/Marquee";
import SampleSlider from "@/components/SampleSlider";

const SHAPES = ["Square (1:1)", "Portrait (9:16)", "Landscape (16:9)"];

// Screen only: no image model is connected yet.
export default function Home() {
  const [prompt, setPrompt] = useState("");
  const [shape, setShape] = useState(SHAPES[0]);

  return (
    <main>
      <header className="brand">
        <span className="brand-mark" aria-hidden="true" />
        Creator Tools
      </header>

      <Billboard />

      <Marquee />

      <div id="samples">
        <SampleSlider />
      </div>

      <div className="panel">
        <label>
          Your description ({prompt.length} / 1000)
          <textarea id="prompt" rows={4} maxLength={1000} value={prompt} onChange={(e) => setPrompt(e.target.value)}
            placeholder="A quiet mountain village at sunrise, soft light, painted style" />
        </label>
        <div className="grid spaced">
          <label>
            Shape
            <select value={shape} onChange={(e) => setShape(e.target.value)}>
              {SHAPES.map((s) => <option key={s}>{s}</option>)}
            </select>
          </label>
        </div>
        <div className="actions">
          <button disabled>Generate (coming soon)</button>
        </div>
        <p className="muted" role="note">Image generation is not available yet. Your text is not sent anywhere.</p>
      </div>

      <div className="panel empty">
        <p className="muted">Your image will appear here.</p>
      </div>
    </main>
  );
}
