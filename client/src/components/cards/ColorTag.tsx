import { PROPERTY_COLOR_FG, PROPERTY_COLOR_HEX, type PropertyColor } from "../../types/game";
import { useCardText } from "../../utils/card-text";

/** A colour group's name on its own colour. */
export function ColorTag({ color }: { color: PropertyColor }) {
  const text = useCardText();
  return (
    <span className="tag" style={{ background: PROPERTY_COLOR_HEX[color], color: PROPERTY_COLOR_FG[color], border: "1.5px solid var(--ink)" }}>
      {text.color(color)}
    </span>
  );
}
