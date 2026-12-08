"use client";

import { useEffect, useRef, useState } from "react";
import "./Navbar.css";

type Item = { label: string; desc?: string; href?: string; soon?: boolean };
type Menu = { label: string; items: Item[] };

// Edit these lists to change the menu. Items without an href are shown as "Soon".
const MENUS: Menu[] = [
  {
    label: "Tools",
    items: [
      { label: "Image Generation", desc: "Make pictures from a description", href: "#prompt" },
      { label: "Video Editing", desc: "Trim, caption and export", soon: true },
      { label: "Speech", desc: "Voice and captions", soon: true },
    ],
  },
  {
    label: "Resources",
    items: [
      { label: "Sample Gallery", desc: "See what others can make", href: "#samples" },
      { label: "Styles & Shapes", desc: "Looks and sizes to try", href: "#styles" },
      { label: "Guides", desc: "Tips for better prompts", soon: true },
    ],
  },
];
const LINKS = [
  { label: "Pricing", href: "#pricing" },
  { label: "Contact", href: "#contact" },
];

export default function Navbar() {
  const [open, setOpen] = useState<string | null>(null); // which dropdown is open
  const [mobile, setMobile] = useState(false); // hamburger menu open
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(null);
        setMobile(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  const close = () => {
    setOpen(null);
    setMobile(false);
  };

  return (
    <header className="nav" ref={ref}>
      <div className="nav-inner">
        <a className="nav-brand" href="#top" onClick={close}>
          <span className="brand-mark" aria-hidden="true" />
          Creator Tools
        </a>

        <button
          type="button"
          className="nav-toggle"
          aria-label="Menu"
          aria-expanded={mobile}
          aria-controls="nav-menu"
          onClick={() => setMobile((m) => !m)}
        >
          {mobile ? "✕" : "☰"}
        </button>

        <nav id="nav-menu" className={`nav-menu${mobile ? " is-open" : ""}`} aria-label="Main">
          {MENUS.map((m) => (
            <div className="nav-dd" key={m.label}>
              <button
                type="button"
                className="nav-link"
                aria-haspopup="true"
                aria-expanded={open === m.label}
                onClick={() => setOpen(open === m.label ? null : m.label)}
              >
                {m.label} <span className="nav-caret" aria-hidden="true">▾</span>
              </button>
              {open === m.label && (
                <div className="nav-panel">
                  {m.items.map((it) =>
                    it.href && !it.soon ? (
                      <a key={it.label} href={it.href} className="nav-item" onClick={close}>
                        <strong>{it.label}</strong>
                        {it.desc && <span>{it.desc}</span>}
                      </a>
                    ) : (
                      <span key={it.label} className="nav-item is-soon" aria-disabled="true">
                        <strong>{it.label} <em>Soon</em></strong>
                        {it.desc && <span>{it.desc}</span>}
                      </span>
                    ),
                  )}
                </div>
              )}
            </div>
          ))}
          {LINKS.map((l) => (
            <a key={l.label} href={l.href} className="nav-link" onClick={close}>
              {l.label}
            </a>
          ))}
          <a href="#prompt" className="nav-cta" onClick={close}>Get started</a>
        </nav>
      </div>
    </header>
  );
}
