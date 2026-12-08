"use client";

import "./Marquee.css";

// Endless looping strip (the "logos moving in a circle" effect).
// Each item is either text or a logo image placed in /public, e.g. { name: "Acme", logo: "/logos/acme.svg" }.
// Only add logos of companies that really use your product.
type Item = { name: string; logo?: string };

const ROW_A: Item[] = [
  { name: "Cinematic" }, { name: "Anime" }, { name: "Love" }, { name: "Movie" },
  { name: "Portrait" }, { name: "Landscape" }, { name: "Poster" }, { name: "Concept art" },
];
const ROW_B: Item[] = [
  { name: "Square 1:1" }, { name: "Portrait 9:16" }, { name: "Landscape 16:9" },
  { name: "Soft light" }, { name: "Neon night" }, { name: "Watercolor" }, { name: "Film still" }, { name: "Pixel art" },
];

function Row({ items, reverse = false, seconds = 40 }: { items: Item[]; reverse?: boolean; seconds?: number }) {
  // The list is rendered twice and the track moves by exactly half its width, so the loop has no jump.
  const list = [...items, ...items];
  return (
    <div className="mq-row">
      <div
        className={`mq-track${reverse ? " reverse" : ""}`}
        style={{ "--mq-s": `${seconds}s` } as React.CSSProperties}
      >
        {list.map((it, i) => (
          <span className="mq-item" key={i} aria-hidden={i >= items.length}>
            {it.logo ? <img src={it.logo} alt={it.name} height={28} draggable={false} /> : it.name}
          </span>
        ))}
      </div>
    </div>
  );
}

export default function Marquee({ title = "Styles and shapes you can make" }: { title?: string }) {
  return (
    <section className="mq" aria-label={title}>
      <p className="mq-title">{title}</p>
      <Row items={ROW_A} />
      <Row items={ROW_B} reverse seconds={48} />
    </section>
  );
}
