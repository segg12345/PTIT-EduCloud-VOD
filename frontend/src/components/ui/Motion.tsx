import React, { useEffect, useLayoutEffect, useRef, useState } from "react";

/**
 * Reactive hook for OS / browser `prefers-reduced-motion: reduce`.
 */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() => {
    if (typeof window === "undefined" || !window.matchMedia) return false;
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  return reduced;
}

/**
 * Top-level page / portal transition wrapper.
 * Keyed by active screen so route/role switches cross-enter smoothly.
 */
export const PageTransition: React.FC<{
  transitionKey: string;
  className?: string;
  children: React.ReactNode;
}> = ({ transitionKey, className = "", children }) => (
  <div key={transitionKey} className={`motion-page-enter ${className}`}>
    {children}
  </div>
);

/**
 * Tab / view panel transition wrapper inside dashboards.
 */
export const TabPanelTransition: React.FC<{
  panelKey: string;
  className?: string;
  children: React.ReactNode;
}> = ({ panelKey, className = "", children }) => (
  <div key={panelKey} className={`motion-panel-enter ${className}`}>
    {children}
  </div>
);

/**
 * Viewport-triggered section reveal (fires once, respects reduced motion).
 */
export const RevealSection: React.FC<{
  children: React.ReactNode;
  className?: string;
  delayMs?: number;
}> = ({ children, className = "", delayMs = 0 }) => {
  const reducedMotion = useReducedMotion();
  const ref = useRef<HTMLDivElement | null>(null);
  const [revealed, setRevealed] = useState<boolean>(reducedMotion);

  useEffect(() => {
    if (reducedMotion) {
      setRevealed(true);
      return;
    }
    const el = ref.current;
    if (!el) return;

    if (typeof IntersectionObserver === "undefined") {
      setRevealed(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setRevealed(true);
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.06, rootMargin: "0px 0px -20px 0px" }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [reducedMotion]);

  return (
    <div
      ref={ref}
      style={
        reducedMotion
          ? undefined
          : {
              opacity: revealed ? 1 : 0,
              transform: revealed ? "translate3d(0, 0, 0)" : "translate3d(0, 10px, 0)",
              transitionProperty: "opacity, transform",
              transitionDuration: "360ms",
              transitionTimingFunction: "var(--ease-out-expo)",
              transitionDelay: delayMs > 0 ? `${Math.min(delayMs, 200)}ms` : undefined,
            }
      }
      className={className}
    >
      {children}
    </div>
  );
};

/**
 * Smooth collapsible disclosure container using CSS Grid 0fr -> 1fr.
 * Avoids jarring height jumps when mounting/unmounting inline forms or fields.
 */
export const CollapsiblePanel: React.FC<{
  open: boolean;
  className?: string;
  innerClassName?: string;
  unmountOnExit?: boolean;
  children: React.ReactNode;
}> = ({
  open,
  className = "",
  innerClassName = "",
  unmountOnExit = false,
  children,
}) => {
  const reducedMotion = useReducedMotion();
  const [mounted, setMounted] = useState<boolean>(open);
  const [expanded, setExpanded] = useState<boolean>(open);

  useEffect(() => {
    if (open) {
      setMounted(true);
      if (reducedMotion) {
        setExpanded(true);
        return;
      }
      let raf2 = 0;
      const raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => setExpanded(true));
      });
      return () => {
        cancelAnimationFrame(raf1);
        cancelAnimationFrame(raf2);
      };
    } else {
      setExpanded(false);
      if (!unmountOnExit) return;
      if (reducedMotion) {
        setMounted(false);
        return;
      }
      const timer = window.setTimeout(() => setMounted(false), 250);
      return () => window.clearTimeout(timer);
    }
  }, [open, reducedMotion, unmountOnExit]);

  if (unmountOnExit && !mounted) return null;

  return (
    <div
      aria-hidden={!open}
      style={{
        display: "grid",
        gridTemplateRows: expanded ? "1fr" : "0fr",
        opacity: expanded ? 1 : 0,
        transition: reducedMotion
          ? "none"
          : "grid-template-rows 250ms var(--ease-subtle), opacity 200ms var(--ease-out-quart)",
      }}
      className={`${!open ? "pointer-events-none" : ""} ${className}`}
    >
      <div className={`overflow-hidden min-h-0 ${innerClassName}`}>{children}</div>
    </div>
  );
};

/**
 * Accessible animated mobile slide-over drawer with backdrop fade,
 * Escape-to-close, and body scroll lock.
 */
export const MobileDrawer: React.FC<{
  open: boolean;
  onClose: () => void;
  ariaLabel: string;
  children: React.ReactNode;
}> = ({ open, onClose, ariaLabel, children }) => {
  const reducedMotion = useReducedMotion();
  const [shouldRender, setShouldRender] = useState<boolean>(open);
  const [visible, setVisible] = useState<boolean>(false);

  useEffect(() => {
    if (open) {
      setShouldRender(true);
      if (reducedMotion) {
        setVisible(true);
        return;
      }
      let raf2 = 0;
      const raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => setVisible(true));
      });
      return () => {
        cancelAnimationFrame(raf1);
        cancelAnimationFrame(raf2);
      };
    } else {
      setVisible(false);
      if (reducedMotion) {
        setShouldRender(false);
        return;
      }
      const timer = window.setTimeout(() => setShouldRender(false), 250);
      return () => window.clearTimeout(timer);
    }
  }, [open, reducedMotion]);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  if (!shouldRender) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
      onClick={onClose}
      className={`lg:hidden fixed inset-0 z-50 transition-opacity duration-component ease-out-quart ${
        visible ? "bg-slate-950/45 opacity-100" : "bg-slate-950/45 opacity-0 pointer-events-none"
      }`}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-64 max-w-[82vw] h-full bg-white shadow-2xl transition-transform duration-component ease-out-expo will-change-transform ${
          visible ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {children}
      </div>
    </div>
  );
};

/**
 * Segmented / Pill navigation with GPU-accelerated sliding indicator pill.
 */
export interface SlidingTabItem<T extends string> {
  id: T;
  label: string;
}

interface SlidingPillTabsProps<T extends string> {
  items: readonly SlidingTabItem<T>[];
  value: T;
  onChange: (id: T) => void;
  ariaLabel?: string;
  containerClassName?: string;
  pillClassName?: string;
  activeTextClassName?: string;
  inactiveTextClassName?: string;
  buttonClassName?: string;
  equalCols?: boolean;
}

export function SlidingPillTabs<T extends string>({
  items,
  value,
  onChange,
  ariaLabel,
  containerClassName = "",
  pillClassName = "bg-[#0A4D7A] rounded-full shadow-sm",
  activeTextClassName = "text-white",
  inactiveTextClassName = "text-slate-600 hover:text-[#0A4D7A]",
  buttonClassName = "px-4 py-1.5 text-xs font-semibold rounded-full",
  equalCols = false,
}: SlidingPillTabsProps<T>) {
  const reducedMotion = useReducedMotion();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [indicator, setIndicator] = useState<{
    left: number;
    top: number;
    width: number;
    height: number;
    ready: boolean;
  }>({ left: 0, top: 0, width: 0, height: 0, ready: false });

  const updateIndicator = () => {
    const activeBtn = btnRefs.current[value];
    if (!activeBtn) return;
    setIndicator({
      left: activeBtn.offsetLeft,
      top: activeBtn.offsetTop,
      width: activeBtn.offsetWidth,
      height: activeBtn.offsetHeight,
      ready: true,
    });
  };

  useLayoutEffect(() => {
    updateIndicator();
  }, [value, items.length]);

  useEffect(() => {
    const el = containerRef.current;
    if (typeof document !== "undefined" && "fonts" in document) {
      void document.fonts.ready.then(() => updateIndicator());
    }
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => updateIndicator());
    ro.observe(el);
    return () => ro.disconnect();
  }, [value]);

  return (
    <div
      ref={containerRef}
      role={ariaLabel ? "navigation" : "tablist"}
      aria-label={ariaLabel}
      className={`relative ${
        equalCols ? "grid grid-cols-2" : "inline-flex flex-wrap items-center gap-1"
      } ${containerClassName}`}
    >
      {indicator.ready && (
        <span
          aria-hidden="true"
          style={{
            transform: `translate3d(${indicator.left}px, ${indicator.top}px, 0)`,
            width: `${indicator.width}px`,
            height: `${indicator.height}px`,
            transition: reducedMotion
              ? "none"
              : "transform 240ms var(--ease-subtle), width 240ms var(--ease-subtle), height 240ms var(--ease-subtle)",
          }}
          className={`pointer-events-none absolute left-0 top-0 z-0 ${pillClassName}`}
        />
      )}

      {items.map((item) => {
        const active = item.id === value;
        return (
          <button
            key={item.id}
            ref={(node) => {
              btnRefs.current[item.id] = node;
            }}
            type="button"
            role={ariaLabel ? undefined : "tab"}
            aria-selected={ariaLabel ? undefined : active}
            aria-current={ariaLabel && active ? "page" : undefined}
            onClick={() => onChange(item.id)}
            className={`relative z-10 cursor-pointer transition-colors duration-micro ease-in-out-cubic ${buttonClassName} ${
              active ? activeTextClassName : inactiveTextClassName
            }`}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}

/**
 * GPU-composited horizontal progress bar using `translate3d` instead of `width`
 * so progress updates never trigger layout recalculation or squash border-radius.
 */
export const ProgressBar: React.FC<{
  value: number;
  trackClassName?: string;
  barClassName?: string;
  animateOnMount?: boolean;
}> = ({
  value,
  trackClassName = "w-full h-1.5 rounded-full bg-slate-100",
  barClassName = "bg-brand",
  animateOnMount = true,
}) => {
  const reducedMotion = useReducedMotion();
  const clamped = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
  const [displayed, setDisplayed] = useState<number>(
    !animateOnMount || reducedMotion ? clamped : 0
  );

  useEffect(() => {
    if (reducedMotion || !animateOnMount) {
      setDisplayed(clamped);
      return;
    }
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => setDisplayed(clamped));
    });
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, [clamped, animateOnMount, reducedMotion]);

  return (
    <div className={`overflow-hidden ${trackClassName}`}>
      <div
        style={{
          transform: `translate3d(-${100 - displayed}%, 0, 0)`,
          transition: reducedMotion
            ? "none"
            : "transform var(--duration-data) var(--ease-out-expo)",
        }}
        className={`w-full h-full rounded-full will-change-transform ${barClassName}`}
      />
    </div>
  );
};

/**
 * GPU-composited vertical bar column for analytics charts.
 */
export const AnimatedChartBar: React.FC<{
  heightPercent: number;
  barClassName: string;
  delayMs?: number;
}> = ({ heightPercent, barClassName, delayMs = 0 }) => {
  const reducedMotion = useReducedMotion();
  const clamped = Math.max(0, Math.min(100, heightPercent));
  const [grown, setGrown] = useState<boolean>(reducedMotion);

  useEffect(() => {
    if (reducedMotion) {
      setGrown(true);
      return;
    }
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => setGrown(true));
    });
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, [reducedMotion]);

  return (
    <div
      style={{ height: `${clamped}%` }}
      className="w-full overflow-hidden rounded-t-lg flex items-end"
    >
      <div
        style={{
          transform: grown ? "scaleY(1)" : "scaleY(0)",
          transformOrigin: "bottom",
          transition: reducedMotion
            ? "none"
            : `transform var(--duration-data) var(--ease-out-expo) ${Math.min(
                delayMs,
                220
              )}ms`,
        }}
        className={`w-full h-full rounded-t-lg will-change-transform ${barClassName}`}
      />
    </div>
  );
};

/**
 * Smooth image reveal wrapper — avoids pop-in while respecting cached images.
 */
export const SmoothImage: React.FC<
  React.ImgHTMLAttributes<HTMLImageElement> & { wrapperClassName?: string }
> = ({ wrapperClassName = "", className = "", onLoad, ...rest }) => {
  const reducedMotion = useReducedMotion();
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [loaded, setLoaded] = useState<boolean>(reducedMotion);

  useEffect(() => {
    if (reducedMotion) {
      setLoaded(true);
      return;
    }
    if (imgRef.current?.complete && imgRef.current.naturalWidth > 0) {
      setLoaded(true);
    }
  }, [reducedMotion, rest.src]);

  return (
    <div className={`overflow-hidden ${wrapperClassName}`}>
      <img
        ref={imgRef}
        onLoad={(e) => {
          setLoaded(true);
          onLoad?.(e);
        }}
        style={
          reducedMotion
            ? undefined
            : {
                opacity: loaded ? 1 : 0,
                transform: loaded ? "scale(1)" : "scale(1.025)",
                transition:
                  "opacity 380ms var(--ease-out-expo), transform 460ms var(--ease-out-expo)",
              }
        }
        className={className}
        {...rest}
      />
    </div>
  );
};

/**
 * Ultra-subtle magnetic wrapper (max ±3px) for primary hero CTAs.
 * Automatically disabled on touch pointers and `prefers-reduced-motion`.
 */
export const MagneticWrap: React.FC<{
  children: React.ReactNode;
  className?: string;
  maxOffsetPx?: number;
}> = ({ children, className = "inline-flex", maxOffsetPx = 3 }) => {
  const reducedMotion = useReducedMotion();
  const ref = useRef<HTMLDivElement | null>(null);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (reducedMotion || e.pointerType !== "mouse") return;
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = Math.max(-maxOffsetPx, Math.min(maxOffsetPx, (e.clientX - cx) * 0.1));
    const dy = Math.max(-maxOffsetPx, Math.min(maxOffsetPx, (e.clientY - cy) * 0.14));
    setOffset({ x: dx, y: dy });
  };

  const handlePointerLeave = () => {
    if (offset.x !== 0 || offset.y !== 0) {
      setOffset({ x: 0, y: 0 });
    }
  };

  return (
    <div
      ref={ref}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      style={
        reducedMotion
          ? undefined
          : {
              transform: `translate3d(${offset.x}px, ${offset.y}px, 0)`,
              transition:
                offset.x === 0 && offset.y === 0
                  ? "transform 220ms var(--ease-out-expo)"
                  : "transform 90ms var(--ease-out-quart)",
            }
      }
      className={className}
    >
      {children}
    </div>
  );
};

/**
 * Calm GPU shimmer skeleton block.
 */
export const SkeletonBlock: React.FC<{ className?: string }> = ({ className = "" }) => (
  <div aria-hidden="true" className={`skeleton-shimmer border border-line-subtle ${className}`} />
);
