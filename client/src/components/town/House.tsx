import type { CSSProperties, ReactNode } from "react";
import type { Look } from "./looks";

const ROOFS: Record<Look["roof"], string> = {
  gable: "M0 44 60 4 120 44z",
  flat: "M0 44V16h18V4h16v12h86v28z",
  saw: "M0 44V24L30 6v18L60 6v18L90 6v18l30-18v38z",
  hip: "M0 44 24 12h72l24 32z",
  step: "M0 44V30h20V18h20V6h40v12h20v12h20v14z",
  barn: "M0 44 12 22 60 4l48 18 12 22z",
};

/** A player's house. The wall is an ordinary box, so whatever is written on
 *  it can grow and the house grows with it. */
export function House({ look, roof = 44, children, style, className }: {
  look: Look;
  /** Height of the roof in px. */
  roof?: number;
  children?: ReactNode;
  style?: CSSProperties;
  className?: string;
}) {
  return (
    <span className={`house${className ? ` ${className}` : ""}`} style={style}>
      <svg viewBox="0 4 120 40" height={roof} preserveAspectRatio="none" aria-hidden="true"><path d={ROOFS[look.roof]} fill={look.color} /></svg>
      <span className="house-wall" style={{ background: look.wall }}>{children}</span>
    </span>
  );
}

/** Only the roof, to stand on a sign. */
export const Roof = ({ look, height }: { look: Look; height: number }) => (
  <svg className="roof" viewBox="0 4 120 40" height={height} preserveAspectRatio="none" aria-hidden="true"><path d={ROOFS[look.roof]} fill={look.color} /></svg>
);

/** The same house as a small sign beside a name. */
export function HouseMark({ look, size = 34, children }: { look: Look; size?: number; children?: ReactNode }) {
  return (
    <House look={look} roof={size * 0.36} className="house-mark" style={{ width: size, height: size }}>{children}</House>
  );
}
