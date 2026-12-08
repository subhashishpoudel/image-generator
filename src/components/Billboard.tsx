"use client";

import { useState } from "react";
import "./Billboard.css";

// Netflix-style billboard: crossfading ads, slow zoom, animated text, progress bars.
// Advancing is driven by the CSS progress bar (onAnimationEnd), so the bar, the zoom
// and the slide change always stay in sync, including when paused.
const DURATION_MS = 6000;

const ADS = [
  {
    src: "/cinematic_01.png",
    tag: "Cinematic",
    title: "Turn one sentence into a film scene",
    text: "Describe the shot and get the light, mood and depth of a movie still.",
  },
  {
    src: "/love_01.png",
    tag: "Love",
    title: "Moments worth keeping",
    text: "Soft light, warm colour and real feeling, made from a few words.",
  },
  {
    src: "/movie_01.png",
    tag: "Movie",
    title: "Posters and key art in seconds",
    text: "Try a title, a mood and a setting. See your idea take shape.",
  },
  {
    src: "/anime_01.png",
    tag: "Anime",
    title: "Your story, drawn your way",
    text: "Bold line work and rich colour for characters and worlds.",
  },
];

export default function Billboard() {
  const [index, setIndex] = useState(0);
  const [hover, setHover] = useState(false);
  const [userPaused, setUserPaused] = useState(false);
  const paused = hover || userPaused;
  const ad = ADS[index];

  const goTry = () => {
    const el = document.getElementById("prompt");
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
    el?.focus({ preventScroll: true });
  };
  const goSamples = () =>
    document.getElementById("samples")?.scrollIntoView({ behavior: "smooth", block: "center" });

  return (
    <section
      className={`billboard${paused ? " is-paused" : ""}`}
      style={{ "--bb-ms": `${DURATION_MS}ms` } as React.CSSProperties}
      aria-roledescription="carousel"
      aria-label="Featured"
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onFocus={() => setHover(true)}
      onBlur={() => setHover(false)}
    >
      {ADS.map((a, i) => (
        <div key={a.src} className={`bb-slide${i === index ? " active" : ""}`} aria-hidden={i !== index}>
          <img src={a.src} alt="" draggable={false} loading={i === 0 ? "eager" : "lazy"} decoding="async" />
        </div>
      ))}
      <div className="bb-shade" />

      <h1 className="bb-eyebrow">Image Generation</h1>

      <div className="bb-content" key={index} aria-live={paused ? "polite" : "off"}>
        <span className="bb-tag">{ad.tag}</span>
        <h2>{ad.title}</h2>
        <p>{ad.text}</p>
        <div className="bb-actions">
          <button type="button" className="bb-btn bb-primary" onClick={goTry}>
            <span aria-hidden="true">▶</span> Try it now
          </button>
          <button type="button" className="bb-btn bb-ghost" onClick={goSamples}>
            See samples
          </button>
        </div>
      </div>

      <div className="bb-controls">
        <button
          type="button"
          className="bb-pause"
          onClick={() => setUserPaused((p) => !p)}
          aria-label={userPaused ? "Play slideshow" : "Pause slideshow"}
        >
          {userPaused ? "▶" : "❚❚"}
        </button>
        <div className="bb-bars">
          {ADS.map((a, i) => (
            <button
              key={a.src}
              type="button"
              className={`bb-bar${i === index ? " active" : ""}`}
              aria-label={`Show ${a.tag}: ${a.title}`}
              aria-current={i === index}
              onClick={() => setIndex(i)}
            >
              <span
                className="bb-fill"
                onAnimationEnd={i === index ? () => setIndex((n) => (n + 1) % ADS.length) : undefined}
              />
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
