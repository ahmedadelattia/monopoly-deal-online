import type { CSSProperties } from "react";
import { FitText } from "../cards/FitText";

/** The delivery van, with whose it is painted on the side. */
export function Van({ name, color, width = 112, style }: { name: string; color: string; width?: number; style?: CSSProperties }) {
  const u = width / 104;
  return (
    <span className="van" aria-hidden="true" style={{ width, height: 52 * u, ...style }}>
      <svg viewBox="0 6 104 52" width={width} height={52 * u}>
        <path d="M2 8h64v42H2z" fill={color} stroke="#fff" strokeWidth="2" />
        <path d="M66 20h20l16 14v16H66z" fill="#f6b81f" />
        <path d="M72 25h12l9 9H72z" fill="#fff" />
        <g className="van-wheels"><circle cx="22" cy="49" r="8.5" fill="#0f1838" stroke="#fff" strokeWidth="2.5" /><circle cx="83" cy="49" r="8.5" fill="#0f1838" stroke="#fff" strokeWidth="2.5" /></g>
      </svg>
      <span className="van-name" style={{ left: 5 * u, top: 5 * u, width: 58 * u, height: 27 * u }}>
        <FitText font="--font-sign" width={56 * u} height={27 * u} max={20 * u} min={9} maxLines={2}>{name}</FitText>
      </span>
    </span>
  );
}
