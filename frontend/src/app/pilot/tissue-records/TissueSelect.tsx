"use client";

import React, { useState, useEffect, useRef, useMemo, useCallback, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import gsap from "gsap";
import { ChevronDown, Check } from "lucide-react";

export interface TissueSelectOption {
  value: string | number;
  label: string;
}

interface TissueSelectProps {
  value: string | number;
  options: TissueSelectOption[];
  onChange: (value: any) => void; // eslint-disable-line @typescript-eslint/no-explicit-any
  disabled?: boolean;
  width?: string;
  variant?: "emerald" | "teal" | "amber" | "violet";
  direction?: "down" | "up" | "auto";
}

interface VariantPalette {
  borderIdle: string;
  accent: string;
  dot: string;
  openBg: string;
  openText: string;
  openBorder: string;
  ring: string;
  hoverGrad: string;
  hoverShadow: string;
  selectedBg: string;
  selectedText: string;
  optHoverGrad: string;
  optHoverShadow: string;
  menuShadow: string;
}

const PALETTES: Record<NonNullable<TissueSelectProps["variant"]>, VariantPalette> = {
  emerald: {
    borderIdle: "rgba(16, 185, 129, 0.34)",
    accent: "#059669",
    dot: "#10b981",
    openBg: "#ecfdf5",
    openText: "#065f46",
    openBorder: "#059669",
    ring: "rgba(16, 185, 129, 0.22)",
    hoverGrad: "linear-gradient(135deg, #059669 0%, #10b981 55%, #0d9488 100%)",
    hoverShadow: "0 10px 24px -6px rgba(5, 150, 105, 0.52), 0 0 0 3px rgba(16, 185, 129, 0.16)",
    selectedBg: "#d1fae5",
    selectedText: "#065f46",
    optHoverGrad: "linear-gradient(135deg, #059669 0%, #10b981 60%, #0d9488 100%)",
    optHoverShadow: "0 6px 16px -4px rgba(5, 150, 105, 0.42)",
    menuShadow: "0 24px 52px -12px rgba(15, 30, 61, 0.2), 0 0 28px -8px rgba(16, 185, 129, 0.22)",
  },
  teal: {
    borderIdle: "rgba(20, 184, 166, 0.36)",
    accent: "#0d9488",
    dot: "#14b8a6",
    openBg: "#f0fdfa",
    openText: "#0f766e",
    openBorder: "#0d9488",
    ring: "rgba(20, 184, 166, 0.24)",
    hoverGrad: "linear-gradient(135deg, #0f766e 0%, #0d9488 55%, #0284c7 100%)",
    hoverShadow: "0 10px 24px -6px rgba(13, 148, 136, 0.54), 0 0 0 3px rgba(20, 184, 166, 0.16)",
    selectedBg: "#ccfbf1",
    selectedText: "#0f766e",
    optHoverGrad: "linear-gradient(135deg, #0f766e 0%, #0d9488 55%, #0284c7 100%)",
    optHoverShadow: "0 6px 16px -4px rgba(13, 148, 136, 0.42)",
    menuShadow: "0 24px 52px -12px rgba(15, 30, 61, 0.2), 0 0 28px -8px rgba(20, 184, 166, 0.22)",
  },
  amber: {
    borderIdle: "rgba(245, 158, 11, 0.38)",
    accent: "#d97706",
    dot: "#f59e0b",
    openBg: "#fffbeb",
    openText: "#92400e",
    openBorder: "#d97706",
    ring: "rgba(245, 158, 11, 0.24)",
    hoverGrad: "linear-gradient(135deg, #d97706 0%, #f59e0b 100%)",
    hoverShadow: "0 10px 24px -6px rgba(217, 119, 6, 0.5), 0 0 0 3px rgba(245, 158, 11, 0.18)",
    selectedBg: "#fef3c7",
    selectedText: "#92400e",
    optHoverGrad: "linear-gradient(135deg, #d97706 0%, #f59e0b 100%)",
    optHoverShadow: "0 6px 16px -4px rgba(217, 119, 6, 0.4)",
    menuShadow: "0 24px 52px -12px rgba(15, 30, 61, 0.2), 0 0 28px -8px rgba(245, 158, 11, 0.2)",
  },
  violet: {
    borderIdle: "rgba(168, 85, 247, 0.36)",
    accent: "#7c3aed",
    dot: "#8b5cf6",
    openBg: "#faf5ff",
    openText: "#6b21a8",
    openBorder: "#7c3aed",
    ring: "rgba(168, 85, 247, 0.22)",
    hoverGrad: "linear-gradient(135deg, #6d28d9 0%, #9333ea 100%)",
    hoverShadow: "0 10px 24px -6px rgba(124, 58, 237, 0.5), 0 0 0 3px rgba(168, 85, 247, 0.16)",
    selectedBg: "#f3e8ff",
    selectedText: "#6b21a8",
    optHoverGrad: "linear-gradient(135deg, #6d28d9 0%, #9333ea 100%)",
    optHoverShadow: "0 6px 16px -4px rgba(124, 58, 237, 0.4)",
    menuShadow: "0 24px 52px -12px rgba(15, 30, 61, 0.2), 0 0 28px -8px rgba(168, 85, 247, 0.2)",
  },
};

const emptySubscribe = () => () => {};

const TissueSelect = React.memo(
  ({
    value,
    options,
    onChange,
    disabled = false,
    width = "140px",
    variant = "emerald",
    direction = "auto",
  }: TissueSelectProps) => {
    const [isOpen, setIsOpen] = useState(false);
    const [isHovered, setIsHovered] = useState(false);
    const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
    const [activeIdx, setActiveIdx] = useState<number>(-1);
    const [coords, setCoords] = useState<{
      top: number;
      left: number;
      width: number;
      openUpward: boolean;
    }>({ top: 0, left: 0, width: 140, openUpward: false });

    const mounted = useSyncExternalStore(
      emptySubscribe,
      () => true,
      () => false
    );

    const triggerRef = useRef<HTMLDivElement>(null);
    const buttonRef = useRef<HTMLButtonElement>(null);
    const menuRef = useRef<HTMLDivElement>(null);

    const theme = PALETTES[variant];

    const displayLabel = useMemo(
      () => options.find((o) => o.value === value)?.label ?? String(value),
      [options, value]
    );

    const updatePosition = useCallback(() => {
      if (!triggerRef.current) return;
      const rect = triggerRef.current.getBoundingClientRect();
      const viewportHeight = window.innerHeight;
      const spaceBelow = viewportHeight - rect.bottom;
      const estimatedMenuHeight = Math.min(options.length * 42 + 16, 268);

      const shouldOpenUp =
        direction === "up" ||
        (direction === "auto" &&
          spaceBelow < estimatedMenuHeight &&
          rect.top > estimatedMenuHeight);

      setCoords({
        top: shouldOpenUp ? rect.top - 8 : rect.bottom + 8,
        left: Math.min(rect.left, window.innerWidth - Math.max(rect.width, 152) - 12),
        width: Math.max(rect.width, 152),
        openUpward: shouldOpenUp,
      });
    }, [options.length, direction]);

    const toggleOpen = () => {
      if (disabled) return;
      if (!isOpen) {
        updatePosition();
        const curIdx = options.findIndex((o) => o.value === value);
        setActiveIdx(curIdx >= 0 ? curIdx : 0);
        setHoveredIdx(null);
        setIsOpen(true);
      } else {
        setIsOpen(false);
      }
    };

    // Subtle GSAP magnetic pull on trigger hover
    useEffect(() => {
      const btn = buttonRef.current;
      if (!btn || disabled) return;
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (reduce) return;

      const xTo = gsap.quickTo(btn, "x", { duration: 0.35, ease: "power3.out" });
      const yTo = gsap.quickTo(btn, "y", { duration: 0.35, ease: "power3.out" });

      const onMove = (e: PointerEvent) => {
        const r = btn.getBoundingClientRect();
        const dx = e.clientX - (r.left + r.width / 2);
        const dy = e.clientY - (r.top + r.height / 2);
        xTo(dx * 0.12);
        yTo(dy * 0.16);
      };
      const onLeave = () => {
        gsap.to(btn, { x: 0, y: 0, duration: 0.55, ease: "elastic.out(1, 0.5)" });
      };

      btn.addEventListener("pointermove", onMove);
      btn.addEventListener("pointerleave", onLeave);
      return () => {
        btn.removeEventListener("pointermove", onMove);
        btn.removeEventListener("pointerleave", onLeave);
      };
    }, [disabled]);

    useEffect(() => {
      if (!isOpen) return;

      const handleClickOutside = (e: MouseEvent) => {
        const target = e.target as Node;
        if (
          triggerRef.current &&
          !triggerRef.current.contains(target) &&
          menuRef.current &&
          !menuRef.current.contains(target)
        ) {
          setIsOpen(false);
        }
      };

      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === "Escape") {
          setIsOpen(false);
          buttonRef.current?.focus();
          return;
        }
        if (e.key === "ArrowDown") {
          e.preventDefault();
          setActiveIdx((prev) => {
            const next = prev < options.length - 1 ? prev + 1 : 0;
            setHoveredIdx(next);
            return next;
          });
        } else if (e.key === "ArrowUp") {
          e.preventDefault();
          setActiveIdx((prev) => {
            const next = prev > 0 ? prev - 1 : options.length - 1;
            setHoveredIdx(next);
            return next;
          });
        } else if (e.key === "Enter" && activeIdx >= 0 && options[activeIdx]) {
          e.preventDefault();
          onChange(options[activeIdx].value);
          setIsOpen(false);
          buttonRef.current?.focus();
        }
      };

      const handleScrollOrResize = () => {
        updatePosition();
      };

      document.addEventListener("mousedown", handleClickOutside);
      document.addEventListener("keydown", handleKeyDown);
      window.addEventListener("scroll", handleScrollOrResize, true);
      window.addEventListener("resize", handleScrollOrResize);

      return () => {
        document.removeEventListener("mousedown", handleClickOutside);
        document.removeEventListener("keydown", handleKeyDown);
        window.removeEventListener("scroll", handleScrollOrResize, true);
        window.removeEventListener("resize", handleScrollOrResize);
      };
    }, [isOpen, updatePosition, options, activeIdx, onChange]);

    const showHoverMorph = isHovered && !isOpen && !disabled;

    const triggerStyle: React.CSSProperties = {
      width: "100%",
      display: "flex",
      justifyContent: "space-between",
      alignItems: "center",
      gap: "8px",
      padding: "0.52rem 0.85rem",
      borderRadius: showHoverMorph ? "15px" : "11px",
      fontFamily: "var(--k-font-display)",
      fontSize: "0.82rem",
      fontWeight: 650,
      cursor: disabled ? "not-allowed" : "pointer",
      userSelect: "none",
      outline: "none",
      opacity: disabled ? 0.55 : 1,
      background: disabled
        ? "#f1f5f9"
        : isOpen
        ? theme.openBg
        : showHoverMorph
        ? theme.hoverGrad
        : "#ffffff",
      border: `1.5px solid ${
        disabled
          ? "rgba(148, 163, 184, 0.3)"
          : isOpen
          ? theme.openBorder
          : showHoverMorph
          ? "transparent"
          : theme.borderIdle
      }`,
      color: disabled
        ? "#64748b"
        : isOpen
        ? theme.openText
        : showHoverMorph
        ? "#ffffff"
        : "#0f1e3d",
      boxShadow: isOpen
        ? `0 0 0 4px ${theme.ring}, 0 8px 20px -6px rgba(15, 30, 61, 0.14)`
        : showHoverMorph
        ? theme.hoverShadow
        : "0 2px 6px rgba(15, 30, 61, 0.06), inset 0 1px 0 rgba(255, 255, 255, 0.9)",
      transform: showHoverMorph ? "translateY(-1.5px)" : "translateY(0)",
      transition:
        "background 0.24s ease, color 0.2s ease, border-color 0.2s ease, border-radius 0.3s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.26s ease, transform 0.26s cubic-bezier(0.22, 1, 0.36, 1)",
    };

    const dropdownMenu = mounted
      ? createPortal(
          <AnimatePresence>
            {isOpen && !disabled && (
              <motion.div
                ref={menuRef}
                role="listbox"
                data-cursor-tone={variant}
                initial={{
                  opacity: 0,
                  scale: 0.94,
                  y: coords.openUpward ? 10 : -10,
                }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{
                  opacity: 0,
                  scale: 0.95,
                  y: coords.openUpward ? 8 : -8,
                }}
                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                className="tissue-select-portal-menu"
                style={{
                  position: "fixed",
                  top: coords.openUpward ? "auto" : `${coords.top}px`,
                  bottom: coords.openUpward
                    ? `${window.innerHeight - coords.top}px`
                    : "auto",
                  left: `${coords.left}px`,
                  width: `${coords.width}px`,
                  backgroundColor: "#ffffff",
                  border: `1.5px solid ${theme.openBorder}`,
                  borderRadius: "15px",
                  maxHeight: "260px",
                  overflowY: "auto",
                  padding: "6px",
                  boxShadow: theme.menuShadow,
                  zIndex: 2147483647,
                  transformOrigin: coords.openUpward
                    ? "bottom center"
                    : "top center",
                }}
              >
                {options.map((opt, idx) => {
                  const isSelected = opt.value === value;
                  const isOptHovered = hoveredIdx === idx;
                  const isActive = activeIdx === idx;
                  const highlight = isOptHovered;

                  return (
                    <div
                      key={String(opt.value)}
                      role="option"
                      aria-selected={isSelected}
                      data-cursor-tone={variant}
                      onMouseEnter={() => {
                        setHoveredIdx(idx);
                        setActiveIdx(idx);
                      }}
                      onMouseLeave={() => setHoveredIdx(null)}
                      onClick={() => {
                        onChange(opt.value);
                        setIsOpen(false);
                        buttonRef.current?.focus();
                      }}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        padding: "0.56rem 0.78rem",
                        borderRadius: highlight ? "12px" : "9px",
                        fontFamily: "var(--k-font-display)",
                        fontSize: "0.82rem",
                        cursor: "pointer",
                        userSelect: "none",
                        marginBottom: idx === options.length - 1 ? 0 : "3px",
                        background: highlight
                          ? theme.optHoverGrad
                          : isSelected
                          ? theme.selectedBg
                          : isActive
                          ? "#f8fafc"
                          : "transparent",
                        color: highlight
                          ? "#ffffff"
                          : isSelected
                          ? theme.selectedText
                          : "#1e293b",
                        fontWeight: isSelected || highlight ? 700 : 500,
                        transform: highlight ? "translateX(4px)" : "translateX(0)",
                        boxShadow: highlight ? theme.optHoverShadow : "none",
                        transition:
                          "background 0.18s ease, color 0.16s ease, transform 0.2s cubic-bezier(0.22, 1, 0.36, 1), border-radius 0.2s ease, box-shadow 0.18s ease",
                      }}
                    >
                      <span
                        style={{
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {opt.label}
                      </span>
                      {isSelected && (
                        <Check
                          size={14}
                          color={highlight ? "#ffffff" : theme.accent}
                          style={{
                            flexShrink: 0,
                            marginLeft: "8px",
                            strokeWidth: 2.8,
                          }}
                        />
                      )}
                    </div>
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )
      : null;

    return (
      <div
        ref={triggerRef}
        style={{
          position: "relative",
          width,
          zIndex: isOpen ? 60 : 1,
        }}
      >
        <button
          ref={buttonRef}
          type="button"
          disabled={disabled}
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          data-cursor-tone={variant}
          onClick={toggleOpen}
          onMouseEnter={() => {
            if (!disabled) setIsHovered(true);
          }}
          onMouseLeave={() => setIsHovered(false)}
          style={triggerStyle}
        >
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "7px",
              overflow: "hidden",
              minWidth: 0,
            }}
          >
            <span
              aria-hidden="true"
              style={{
                width: "6px",
                height: "6px",
                borderRadius: "50%",
                flexShrink: 0,
                backgroundColor: showHoverMorph ? "#ffffff" : theme.dot,
                boxShadow: showHoverMorph
                  ? "0 0 8px rgba(255, 255, 255, 0.9)"
                  : `0 0 0 2.5px ${theme.ring}`,
                transition: "background-color 0.2s ease, box-shadow 0.2s ease",
              }}
            />
            <span
              style={{
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
                letterSpacing: "0.01em",
              }}
            >
              {displayLabel || "SELECT..."}
            </span>
          </span>
          <ChevronDown
            size={15}
            style={{
              transform: isOpen ? "rotate(180deg)" : "rotate(0deg)",
              transition: "transform 0.26s cubic-bezier(0.22, 1, 0.36, 1), color 0.2s ease",
              color: showHoverMorph ? "#ffffff" : isOpen ? theme.accent : "#64748b",
              flexShrink: 0,
            }}
          />
        </button>

        {dropdownMenu}
      </div>
    );
  }
);

TissueSelect.displayName = "TissueSelect";

export default TissueSelect;
