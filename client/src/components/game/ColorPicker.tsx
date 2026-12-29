import type { ReactNode } from "react";
import {
  PROPERTY_COLOR_FG,
  PROPERTY_COLOR_HEX,
  PropertyColor,
  RENT_VALUES,
  SET_SIZE,
  isSetComplete,
  type ClientPlayer,
} from "../../types/game";
import { useCardText } from "../../utils/card-text";
import { rentGainFor } from "./rules";

export function Choice({ on, disabled, onClick, children }: { on?: boolean; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className="choice" aria-pressed={!!on} disabled={disabled} onClick={onClick}>
      {children}
    </button>
  );
}

/** Colour tiles that show what each choice does to your rent. */
export function ColorPicker({ colors, player, current, onPick }: {
  colors: PropertyColor[];
  player: ClientPlayer;
  current?: PropertyColor;
  onPick: (color: PropertyColor) => void;
}) {
  const text = useCardText();
  const { t } = text;
  const gains = colors
    .filter((c) => c !== PropertyColor.Unassigned && c !== current)
    .map((color) => ({ color, gain: rentGainFor(color, player) }))
    .sort((a, b) => b.gain - a.gain);
  const best = gains.length > 1 && gains[0].gain > 0 ? gains[0].color : undefined;

  return (
    <div className="picker">
      {colors.map((color) => {
        if (color === PropertyColor.Unassigned) {
          return (
            <Choice key={color} disabled={color === current} onClick={() => onPick(color)}>
              <span style={{ padding: 14, fontWeight: 700, fontSize: 17 }}>
                {color === current ? `${t.colors.rainbow} (${t.common.current})` : t.game.decideLater}
              </span>
            </Choice>
          );
        }
        const count = player.properties.find((s) => s.color === color && !isSetComplete(s))?.cards.length ?? 0;
        const lands = Math.min(count, SET_SIZE[color] - 1);
        const completes = count + 1 >= SET_SIZE[color];
        return (
          <Choice key={color} disabled={color === current} onClick={() => onPick(color)}>
            <span className="choice-band" style={{ background: PROPERTY_COLOR_HEX[color], color: PROPERTY_COLOR_FG[color] }}>
              {text.color(color)} <span dir="ltr">{count}/{SET_SIZE[color]}</span>
            </span>
            <span className="choice-flags">
              {color === current && <span className="tag">{t.common.current}</span>}
              {completes && color !== current && <span className="tag">{t.common.completesSet}</span>}
              {color === best && <span className="tag tag-warn">{t.common.best}</span>}
            </span>
            <span style={{ display: "flex", padding: "0 10px 10px", gap: 4 }}>
              {RENT_VALUES[color].map((rent, i) => (
                <span key={i} className="rung" data-on={(i === lands && color !== current) || undefined} dir="ltr">{rent}M</span>
              ))}
            </span>
          </Choice>
        );
      })}
    </div>
  );
}
