"use client";

import React, { useEffect, useRef, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import gsap from "gsap";
import type { LucideIcon } from "lucide-react";
import styles from "./TissueMorph.module.css";

export type MorphTone = "emerald" | "teal" | "danger" | "amber" | "violet";
export type MorphButtonVariant = "emerald" | "teal" | "danger" | "amber" | "primary" | "ghost";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

/* ==========================================================================
   MorphButton — Cursor-origin liquid ink wave + magnetic tilt + full hover flip
   ========================================================================== */
interface MorphButtonProps {
  children: React.ReactNode;
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void;
  disabled?: boolean;
  variant?: MorphButtonVariant;
  cursorLabel?: string;
  onHoverTone?: (tone: MorphTone | null) => void;
  className?: string;
  style?: React.CSSProperties;
  type?: "button" | "submit" | "reset";
  title?: string;
}

export function MorphButton({
  children,
  onClick,
  disabled = false,
  variant = "emerald",
  cursorLabel,
  onHoverTone,
  className,
  style,
  type = "button",
  title,
}: MorphButtonProps) {
  const btnRef = useRef<HTMLButtonElement>(null);
  const inkRef = useRef<HTMLSpanElement>(null);

  const cursorTone: MorphTone | undefined =
    variant === "danger"
      ? "danger"
      : variant === "amber"
      ? "amber"
      : variant === "teal"
      ? "teal"
      : variant === "ghost"
      ? undefined
      : "emerald";

  useEffect(() => {
    const btn = btnRef.current;
    const ink = inkRef.current;
    if (!btn || !ink) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) return;

    gsap.set(btn, { transformPerspective: 650 });
    const xTo = gsap.quickTo(btn, "x", { duration: 0.42, ease: "power3.out" });
    const yTo = gsap.quickTo(btn, "y", { duration: 0.42, ease: "power3.out" });
    const rxTo = gsap.quickTo(btn, "rotationX", { duration: 0.35, ease: "power2.out" });
    const ryTo = gsap.quickTo(btn, "rotationY", { duration: 0.35, ease: "power2.out" });

    const setInkOrigin = (e: PointerEvent) => {
      const r = btn.getBoundingClientRect();
      const lx = e.clientX - r.left;
      const ly = e.clientY - r.top;
      const diameter = Math.hypot(r.width, r.height) * 2.2;
      gsap.set(ink, {
        x: lx,
        y: ly,
        width: diameter,
        height: diameter,
        marginLeft: -diameter / 2,
        marginTop: -diameter / 2,
      });
    };

    const handleEnter = (e: PointerEvent) => {
      if (btn.disabled) return;
      setInkOrigin(e);
      gsap.killTweensOf(ink);
      gsap.fromTo(
        ink,
        { scale: 0, opacity: 1 },
        { scale: 1.15, opacity: 1, duration: 0.52, ease: "power3.out" }
      );
      if (onHoverTone && cursorTone) onHoverTone(cursorTone);
    };

    const handleMove = (e: PointerEvent) => {
      if (btn.disabled) return;
      const r = btn.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2);
      const dy = e.clientY - (r.top + r.height / 2);
      xTo(dx * 0.16);
      yTo(dy * 0.22);
      rxTo((-dy / Math.max(r.height, 1)) * 9);
      ryTo((dx / Math.max(r.width, 1)) * 9);
      setInkOrigin(e);
    };

    const handleLeave = (e: PointerEvent) => {
      setInkOrigin(e);
      gsap.killTweensOf(ink);
      gsap.to(ink, { scale: 0, opacity: 0, duration: 0.42, ease: "power2.in" });
      gsap.to(btn, {
        x: 0,
        y: 0,
        rotationX: 0,
        rotationY: 0,
        duration: 0.72,
        ease: "elastic.out(1, 0.5)",
      });
      if (onHoverTone) onHoverTone(null);
    };

    btn.addEventListener("pointerenter", handleEnter);
    btn.addEventListener("pointermove", handleMove);
    btn.addEventListener("pointerleave", handleLeave);

    return () => {
      btn.removeEventListener("pointerenter", handleEnter);
      btn.removeEventListener("pointermove", handleMove);
      btn.removeEventListener("pointerleave", handleLeave);
    };
  }, [cursorTone, onHoverTone]);

  return (
    <button
      ref={btnRef}
      type={type}
      disabled={disabled}
      onClick={onClick}
      title={title}
      data-cursor={disabled ? undefined : cursorLabel}
      data-cursor-tone={disabled ? undefined : cursorTone}
      data-cursor-morph={cursorLabel ? "pill" : undefined}
      className={cx(styles.morphBtn, styles[`btn_${variant}`], className)}
      style={style}
    >
      <span ref={inkRef} className={styles.morphBtnInk} aria-hidden="true" />
      <span className={styles.morphBtnOrbit} aria-hidden="true" />
      <span className={styles.morphBtnContent}>{children}</span>
    </button>
  );
}

/* ==========================================================================
   MorphCard — Spotlight aura + orbiting conic border + optional 3D tilt
   ========================================================================== */
interface MorphCardProps {
  children: React.ReactNode;
  tone?: "emerald" | "teal" | "danger" | "amber";
  tiltMax?: number;
  className?: string;
  style?: React.CSSProperties;
  onClick?: (e: React.MouseEvent<HTMLDivElement>) => void;
  cursorLabel?: string;
  onHoverTone?: (tone: MorphTone | null) => void;
}

export function MorphCard({
  children,
  tone = "emerald",
  tiltMax = 0,
  className,
  style,
  onClick,
  cursorLabel,
  onHoverTone,
}: MorphCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = cardRef.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) return;

    if (tiltMax > 0) gsap.set(el, { transformPerspective: 900 });
    const rxTo = tiltMax > 0 ? gsap.quickTo(el, "rotationX", { duration: 0.4, ease: "power2.out" }) : null;
    const ryTo = tiltMax > 0 ? gsap.quickTo(el, "rotationY", { duration: 0.4, ease: "power2.out" }) : null;

    const handleEnter = () => {
      if (onHoverTone) onHoverTone(tone);
    };

    const handleMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const px = e.clientX - r.left;
      const py = e.clientY - r.top;
      el.style.setProperty("--mx", `${px}px`);
      el.style.setProperty("--my", `${py}px`);

      if (rxTo && ryTo && r.width > 0 && r.height > 0) {
        const nx = px / r.width - 0.5;
        const ny = py / r.height - 0.5;
        rxTo(-ny * tiltMax * 2);
        ryTo(nx * tiltMax * 2);
      }
    };

    const handleLeave = () => {
      if (tiltMax > 0) {
        gsap.to(el, { rotationX: 0, rotationY: 0, duration: 0.6, ease: "elastic.out(1, 0.55)" });
      }
      if (onHoverTone) onHoverTone(null);
    };

    el.addEventListener("pointerenter", handleEnter);
    el.addEventListener("pointermove", handleMove);
    el.addEventListener("pointerleave", handleLeave);

    return () => {
      el.removeEventListener("pointerenter", handleEnter);
      el.removeEventListener("pointermove", handleMove);
      el.removeEventListener("pointerleave", handleLeave);
    };
  }, [tiltMax, tone, onHoverTone]);

  return (
    <div
      ref={cardRef}
      onClick={onClick}
      data-cursor={cursorLabel}
      data-cursor-tone={tone}
      className={cx(styles.morphCard, styles[`card_${tone}`], className)}
      style={style}
    >
      <div className={styles.morphCardSpotlight} aria-hidden="true" />
      <div className={styles.morphCardBorder} aria-hidden="true" />
      <div className={styles.morphCardInner}>{children}</div>
    </div>
  );
}

/* ==========================================================================
   MorphKpiCard — GSAP animated numeric counter + full gradient inversion on hover
   ========================================================================== */
interface MorphKpiCardProps {
  icon: LucideIcon;
  label: string;
  value: number | string;
  sub?: React.ReactNode;
  tone?: "emerald" | "teal" | "danger" | "amber";
  onClick?: () => void;
  cursorLabel?: string;
  onHoverTone?: (tone: MorphTone | null) => void;
  formatNumber?: boolean;
}

export function MorphKpiCard({
  icon: Icon,
  label,
  value,
  sub,
  tone = "emerald",
  onClick,
  cursorLabel,
  onHoverTone,
  formatNumber = true,
}: MorphKpiCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const numRef = useRef<HTMLSpanElement>(null);
  const prevValRef = useRef<number>(0);

  const isNumeric = typeof value === "number" && Number.isFinite(value);

  useEffect(() => {
    if (!isNumeric || !numRef.current) return;
    const node = numRef.current;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      node.textContent = formatNumber ? value.toLocaleString("fr-FR") : String(value);
      prevValRef.current = value;
      return;
    }

    const proxy = { val: prevValRef.current };
    const tween = gsap.to(proxy, {
      val: value,
      duration: 0.85,
      ease: "power3.out",
      onUpdate: () => {
        if (numRef.current) {
          const rounded = Math.round(proxy.val);
          numRef.current.textContent = formatNumber ? rounded.toLocaleString("fr-FR") : String(rounded);
        }
      },
      onComplete: () => {
        prevValRef.current = value;
      },
    });

    return () => {
      tween.kill();
    };
  }, [value, isNumeric, formatNumber]);

  useEffect(() => {
    const el = cardRef.current;
    if (!el) return;
    const handleEnter = () => {
      if (onHoverTone) onHoverTone(tone);
    };
    const handleMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      el.style.setProperty("--mx", `${e.clientX - r.left}px`);
      el.style.setProperty("--my", `${e.clientY - r.top}px`);
    };
    const handleLeave = () => {
      if (onHoverTone) onHoverTone(null);
    };
    el.addEventListener("pointerenter", handleEnter);
    el.addEventListener("pointermove", handleMove);
    el.addEventListener("pointerleave", handleLeave);
    return () => {
      el.removeEventListener("pointerenter", handleEnter);
      el.removeEventListener("pointermove", handleMove);
      el.removeEventListener("pointerleave", handleLeave);
    };
  }, [tone, onHoverTone]);

  return (
    <div
      ref={cardRef}
      onClick={onClick}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={(e) => {
        if (onClick && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          onClick();
        }
      }}
      data-cursor={cursorLabel}
      data-cursor-tone={tone}
      data-cursor-morph={cursorLabel ? "pill" : undefined}
      className={cx(styles.kpiCard, styles[`kpi_${tone}`], onClick && styles.kpiCardClickable)}
    >
      <div className={styles.kpiFill} aria-hidden="true" />
      <div className={styles.kpiSpotlight} aria-hidden="true" />
      <div className={styles.kpiWatermark} aria-hidden="true">
        <Icon size={88} strokeWidth={1.6} />
      </div>
      <div className={styles.kpiBody}>
        <span className={styles.kpiLabel}>{label}</span>
        <span className={styles.kpiIconBox}>
          <Icon size={17} strokeWidth={2.2} />
        </span>
      </div>
      <div className={styles.kpiValue}>
        {isNumeric ? <span ref={numRef}>{formatNumber ? value.toLocaleString("fr-FR") : value}</span> : value}
      </div>
      {sub && <div className={styles.kpiSub}>{sub}</div>}
    </div>
  );
}

/* ==========================================================================
   LuxuryModalPortal — Escapes PilotLayout stacking context (z-index: 1)
   and renders cleanly above PilotNavbar (z-index: 1000) via document.body
   ========================================================================== */
const noopSubscribe = () => () => {};

interface LuxuryModalPortalProps {
  isOpen: boolean;
  onClose?: () => void;
  locked?: boolean;
  width?: string;
  accent?: "emerald" | "teal";
  children: React.ReactNode;
  panelStyle?: React.CSSProperties;
}

export function LuxuryModalPortal({
  isOpen,
  onClose,
  locked = false,
  width = "740px",
  accent = "emerald",
  children,
  panelStyle,
}: LuxuryModalPortalProps) {
  const mounted = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false
  );

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  if (!mounted) return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !locked && onClose) {
              onClose();
            }
          }}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 6000,
            backgroundColor: "rgba(11, 24, 46, 0.54)",
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            padding: "28px 18px",
            overflowY: "auto",
          }}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            initial={{ opacity: 0, scale: 0.95, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ type: "spring", stiffness: 360, damping: 30 }}
            onMouseDown={(e) => e.stopPropagation()}
            style={{
              background: "#ffffff",
              border: "1px solid rgba(15, 30, 61, 0.1)",
              borderRadius: "24px",
              width,
              maxWidth: "100%",
              maxHeight: "min(88vh, calc(100vh - 56px))",
              display: "flex",
              flexDirection: "column",
              boxShadow:
                "0 40px 84px -18px rgba(11, 24, 46, 0.42), 0 12px 32px -12px rgba(5, 150, 105, 0.22), inset 0 1px 0 rgba(255, 255, 255, 0.95)",
              position: "relative",
              overflow: "hidden",
              fontFamily: "var(--k-font-display)",
              ...panelStyle,
            }}
          >
            <div
              aria-hidden="true"
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                right: 0,
                height: "3px",
                background:
                  accent === "teal"
                    ? "linear-gradient(90deg, #0d9488 0%, #0ea5e9 55%, #10b981 100%)"
                    : "linear-gradient(90deg, #059669 0%, #10b981 48%, #0d9488 100%)",
                zIndex: 3,
              }}
            />
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}

