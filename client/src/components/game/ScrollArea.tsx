import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { useI18n } from "../../i18n";

/** A scrolling region that says when there is more below. */
export function ScrollArea({ className = "", style, children }: { className?: string; style?: CSSProperties; children: ReactNode }) {
  const t = useI18n((s) => s.t);
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [below, setBelow] = useState(false);

  useEffect(() => {
    const el = outer.current;
    if (!el || !inner.current) return;
    const check = () => setBelow(el.scrollHeight - el.scrollTop - el.clientHeight > 14);
    const ro = new ResizeObserver(check);
    ro.observe(el);
    ro.observe(inner.current);
    el.addEventListener("scroll", check, { passive: true });
    return () => {
      ro.disconnect();
      el.removeEventListener("scroll", check);
    };
  }, []);

  return (
    <div style={{ position: "relative", minHeight: 0, minWidth: 0, display: "flex", flexDirection: "column", ...style }}>
      <div ref={outer} className={`scroll-y ${className}`} style={{ flex: 1, minHeight: 0 }}>
        <div ref={inner}>{children}</div>
      </div>
      {below && (
        <button type="button" className="more" onClick={() => outer.current?.scrollBy({ top: outer.current.clientHeight * 0.8, behavior: "smooth" })}>
          {t.table.more} <ChevronDown size={18} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
