import { useLayoutEffect, useRef, useState, type RefObject } from "react";

/** The inner width of an element, kept up to date. */
export function useWidth<T extends HTMLElement>(initial: number): [RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(initial);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => {
      const s = getComputedStyle(el);
      setWidth(Math.floor(el.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight)));
    };
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width];
}
