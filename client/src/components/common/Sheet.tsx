import { useEffect, useId, useRef, type KeyboardEvent, type ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { X } from "lucide-react";
import { useI18n } from "../../i18n";

const FOCUSABLE = "button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), [tabindex='0']";

/** The one dialog. It rises from the bottom on phones, docks to the side on
 *  short landscape screens and centres on larger ones. Leave out `onClose`
 *  when an answer is required. */
export function Sheet({ title, aside, onClose, footer, wide, children }: {
  title: string;
  /** Beside the title, for example a countdown. */
  aside?: ReactNode;
  onClose?: () => void;
  footer?: ReactNode;
  wide?: boolean;
  children: ReactNode;
}) {
  const t = useI18n((s) => s.t);
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    ref.current?.focus({ preventScroll: true });
    return () => before?.focus?.({ preventScroll: true });
  }, []);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      onClose?.();
    }
    if (e.key !== "Tab" || !ref.current) return;
    const items = [...ref.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
    if (items.length === 0) return;
    const first = items[0];
    const last = items[items.length - 1];
    const at = document.activeElement;
    if (e.shiftKey && (at === first || at === ref.current)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && at === last) {
      e.preventDefault();
      first.focus();
    }
  };

  return (
    <>
      <div className="sheet-scrim" onClick={onClose} />
      <motion.div
        ref={ref} role="dialog" aria-modal="true" aria-labelledby={id} tabIndex={-1}
        className={`sheet no-text-select${wide ? " sheet-wide" : ""}`} onKeyDown={onKeyDown}
        initial={reduce ? false : { y: 24 }} animate={{ y: 0 }} transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      >
        <div className="sheet-head">
          <h2 id={id}>{title}</h2>
          {aside}
          {onClose ? (
            <button type="button" className="icon-btn" onClick={onClose} aria-label={t.ui.close}><X size={24} /></button>
          ) : <span style={{ height: 44 }} />}
        </div>
        <div className="sheet-body">{children}</div>
        {footer && <div className="sheet-foot">{footer}</div>}
      </motion.div>
    </>
  );
}
