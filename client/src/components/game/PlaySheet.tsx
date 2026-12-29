import { useState } from "react";
import { PropertyColor, type Card, type ClientGameState, type ClientPlayer } from "../../types/game";
import { isRainbow, useCardText } from "../../utils/card-text";
import { Sheet } from "../common/Sheet";
import { GameCard } from "../cards/GameCard";
import { ColorTag } from "../cards/ColorTag";
import { Choice, ColorPicker } from "./ColorPicker";
import { rainbowColors } from "./rules";

/** Which colour a wildcard should count as. */
export function ColorSheet({ card, state, me, title, current, onClose, onPick }: {
  card: Card;
  state: ClientGameState;
  me: ClientPlayer;
  title: string;
  current?: PropertyColor;
  onClose: () => void;
  onPick: (color: PropertyColor) => void;
}) {
  const { t } = useCardText();
  return (
    <Sheet title={title} onClose={onClose}>
      <p className="sheet-p">{t.table.helpColor}</p>
      <ColorPicker colors={isRainbow(card) ? rainbowColors(card, me, state.settings) : (card.colors ?? [])} player={me} current={current} onPick={onPick} />
    </Sheet>
  );
}

/** Places a property and gathers undecided rainbow wildcards into its set. */
export function GroupSheet({ card, me, onClose, onConfirm }: {
  card: Card;
  me: ClientPlayer;
  onClose: () => void;
  onConfirm: (color: PropertyColor, wildcardIds: string[]) => void;
}) {
  const text = useCardText();
  const { t } = text;
  const wilds = me.properties.find((s) => s.color === PropertyColor.Unassigned)?.cards ?? [];
  const only = card.colors?.length === 1 ? card.colors[0] : null;
  const [color, setColor] = useState<PropertyColor | null>(only);
  const [picked, setPicked] = useState<string[]>([]);
  return (
    <Sheet title={t.game.groupWithRainbow} onClose={onClose} footer={
      <button type="button" className="btn btn-lg btn-block btn-primary" disabled={!color} onClick={() => color && onConfirm(color, picked)}>{t.table.play}</button>
    }>
      {!only && (
        <>
          <p className="sheet-p">{t.game.playAsColor}</p>
          <div className="stack">
            {(card.colors ?? []).filter((c) => c !== PropertyColor.Unassigned).map((c) => (
              <Choice key={c} on={color === c} onClick={() => setColor(c)}><span style={{ padding: 12, display: "block", textAlign: "start" }}><ColorTag color={c} /></span></Choice>
            ))}
          </div>
        </>
      )}
      <p className="sheet-p" style={{ marginTop: 12 }}>{t.game.howManyRainbow}</p>
      <div className="card-row">
        {wilds.map((w) => (
          <GameCard key={w.id} card={w} width={92} selected={picked.includes(w.id)} onClick={() => setPicked((p) => (p.includes(w.id) ? p.filter((i) => i !== w.id) : [...p, w.id]))} />
        ))}
      </div>
    </Sheet>
  );
}
