import type { CSSProperties } from "react";
import { fitText, useFontVersion, type FitOptions } from "../../utils/fit-text";

/** A name printed whole at the largest size its space allows. */
export function FitText({ children, style, align = "center", className, ...fit }: FitOptions & {
  children: string;
  align?: "center" | "start" | "end";
  style?: CSSProperties;
  className?: string;
}) {
  useFontVersion();
  const { lines, size, squeeze, leading } = fitText(children, fit);
  return (
    <span className={className ? `fit ${className}` : "fit"} data-align={align} style={{ width: fit.width, fontFamily: `var(${fit.font ?? "--font-card"})`, fontSize: size, lineHeight: leading, fontWeight: fit.weight ?? 700, alignItems: align, ...style }}>
      {lines.map((line, i) => (
        <span key={i} style={squeeze < 1 ? { transform: `scaleX(${squeeze.toFixed(3)})` } : undefined}>{line}{i < lines.length - 1 ? " " : ""}</span>
      ))}
    </span>
  );
}
