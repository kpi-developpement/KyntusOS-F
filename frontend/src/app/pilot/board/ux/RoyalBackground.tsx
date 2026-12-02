"use client";

import React, { useEffect, useRef, useState } from "react";
import styles from "./RoyalBackground.module.css";

// Fond du board (le fond global est désactivé sur cette page) :
// base dégradée statique, sol en perspective, flux de lumière verticaux,
// halo qui suit la souris (1 transform max par image, rien quand la souris
// ne bouge pas). Tout est en pause quand l'onglet est caché.
const STREAMS = [8, 21, 37, 58, 74, 91];

export default function RoyalBackground() {
  const auraRef = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    let raf = 0;
    let x = -1000;
    let y = -1000;
    const apply = () => {
      raf = 0;
      if (auraRef.current) auraRef.current.style.transform = `translate3d(${x - 260}px, ${y - 260}px, 0)`;
    };
    const onMove = (e: PointerEvent) => {
      x = e.clientX;
      y = e.clientY;
      if (!raf) raf = requestAnimationFrame(apply);
    };
    const onVisibility = () => setPaused(document.hidden);
    window.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return (
    <div className={`${styles.container} ${paused ? styles.paused : ""}`} aria-hidden>
      <div className={styles.topBeam} />
      <div className={styles.streams}>
        {STREAMS.map((left, i) => (
          <span key={left} style={{ left: `${left}%`, animationDelay: `${-i * 1.7}s`, animationDuration: `${7 + (i % 3) * 2}s` }} />
        ))}
      </div>
      <div ref={auraRef} className={styles.interactiveAura} />
      <div className={styles.grid3d} />
    </div>
  );
}
