"use client";

import { useEffect, useRef, useState } from "react";

const CATEGORIES = [
  { id: "cinematic", label: "Cinematic" },
  { id: "love", label: "Love" },
  { id: "movie", label: "Movie" },
  { id: "anime", label: "Anime" },
];
const PER_CATEGORY = 10;

// Dzine itself does not autoplay. Set to 0 to turn it off.
const AUTOPLAY_MS = 4000;
const ANIM_MS = 450; // must match the transition time in globals.css
const DRAG_START_PX = 6;
const DRAG_COMMIT = 0.15; // fraction of one slide you must drag to change slide

// cinematic_01, love_01, movie_01, anime_01, cinematic_02, ... so the styles alternate
const SLIDES = Array.from({ length: PER_CATEGORY }, (_, i) =>
  CATEGORIES.map((c) => ({
    src: `/${c.id}_${String(i + 1).padStart(2, "0")}.png`,
    label: c.label,
  })),
).flat();

const N = SLIDES.length;
// Like Dzine: the list is repeated 3 times so there is always a slide on both sides.
// We sit in the middle copy and jump back to it (without animation) after moving out.
const TRACK = [...SLIDES, ...SLIDES, ...SLIDES];

export default function SampleSlider() {
  const [pos, setPos] = useState(N); // index in TRACK; the middle copy starts at N
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [normalizing, setNormalizing] = useState(false);

  const trackRef = useRef<HTMLDivElement>(null);
  const drag = useRef({ down: false, moved: false, startX: 0, dx: 0 });
  const justDragged = useRef(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  // After the slide animation ends outside the middle copy, jump back to the same picture
  // in the middle copy with transitions switched off, so nobody sees the jump.
  useEffect(() => {
    if (pos >= N && pos < 2 * N) return;
    const t = setTimeout(() => {
      setNormalizing(true);
      setPos((p) => N + (((p % N) + N) % N));
    }, ANIM_MS + 20);
    return () => clearTimeout(t);
  }, [pos]);

  useEffect(() => {
    if (!normalizing) return;
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setNormalizing(false)));
    return () => cancelAnimationFrame(id);
  }, [normalizing]);

  // next slide every AUTOPLAY_MS; the timer restarts after any change
  useEffect(() => {
    if (!AUTOPLAY_MS || paused || reduced || dragging) return;
    const t = setTimeout(() => setPos((p) => p + 1), AUTOPLAY_MS);
    return () => clearTimeout(t);
  }, [pos, paused, reduced, dragging]);

  const step = () => {
    const kids = trackRef.current?.children;
    if (!kids || kids.length < 2) return 1;
    return (kids[1] as HTMLElement).offsetLeft - (kids[0] as HTMLElement).offsetLeft || 1;
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    drag.current = { down: true, moved: false, startX: e.clientX, dx: 0 };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d.down) return;
    d.dx = e.clientX - d.startX;
    if (!d.moved) {
      if (Math.abs(d.dx) < DRAG_START_PX) return;
      d.moved = true;
      setDragging(true);
      // capture only once it is really a drag, so a plain click still reaches the slide
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    }
    trackRef.current?.style.setProperty("--drag", `${d.dx}px`);
  };

  const endDrag = () => {
    const d = drag.current;
    if (!d.down) return;
    d.down = false;
    if (!d.moved) return;
    justDragged.current = true;
    setTimeout(() => (justDragged.current = false), 0);
    const needed = step() * DRAG_COMMIT;
    trackRef.current?.style.removeProperty("--drag");
    setDragging(false);
    if (d.dx <= -needed) setPos((p) => p + 1);
    else if (d.dx >= needed) setPos((p) => p - 1);
  };

  const onSlideClick = (i: number) => {
    if (justDragged.current || i === pos) return;
    setPos(i);
  };

  const curNo = (((pos % N) + N) % N) + 1;

  return (
    <section
      className="slider"
      aria-roledescription="carousel"
      aria-label="Sample images"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div
        className={`slider-viewport${dragging ? " is-dragging" : ""}${normalizing ? " is-normalizing" : ""}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        <div ref={trackRef} className="slider-track" style={{ "--pos": pos } as React.CSSProperties}>
          {TRACK.map((s, i) => {
            const active = i === pos;
            const near = Math.abs(i - pos) <= 1;
            return (
              <button
                key={i}
                type="button"
                className={`slide${active ? " active" : ""}`}
                aria-label={active ? `${s.label} sample image, ${curNo} of ${N}` : `Show ${s.label} sample image`}
                aria-pressed={active}
                aria-hidden={near ? undefined : true}
                tabIndex={near ? 0 : -1}
                onClick={() => onSlideClick(i)}
              >
                <img
                  src={s.src}
                  alt=""
                  draggable={false}
                  loading={Math.abs(i - pos) <= 2 ? "eager" : "lazy"}
                  decoding="async"
                />
                <span className="slide-copy">
                  <span className="slide-tag">{s.label}</span>
                  <span className="slide-count">{(i % N) + 1} / {N}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
      <button className="slider-btn left" onClick={() => setPos((p) => p - 1)} aria-label="Previous image">‹</button>
      <button className="slider-btn right" onClick={() => setPos((p) => p + 1)} aria-label="Next image">›</button>
    </section>
  );
}
