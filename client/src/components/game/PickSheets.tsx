import { useState } from "react";
import { Check } from "lucide-react";
import {
  CardType, PROPERTY_COLOR_FG, PROPERTY_COLOR_HEX, SET_SIZE, isSetComplete,
  type Card, type ClientGameState, type ClientPlayer, type PropertyColor,
} from "../../types/game";
import { useCardText } from "../../utils/card-text";
import { comma, fmt } from "../../i18n/format";
import { Sheet } from "../common/Sheet";
import { GameCard } from "../cards/GameCard";
import { HouseMark } from "../town/House";
import { lookOf } from "../town/looks";
import type { Targets } from "./aim";
import { COLORS } from "./rules";

/** One card from every player, one player at a time, and nothing is taken
 *  before the last button. Someone with a single card needs no choice. */
export function PicksSheet({ card, state, targets, onClose, onDone }: {
  card: Card;
  state: ClientGameState;
  targets: Targets;
  onClose: () => void;
  onDone: (picks: Record<string, string>) => void;
}) {
  const text = useCardText();
  const { t } = text;
  const m = t.modes;
  const { piles } = targets;
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const [at, setAt] = useState(() => Math.max(0, piles.findIndex((p) => p.cards.length > 1)));
  // The table can change underneath, so a pick only counts while it is there.
  const pickOf = (p: Targets["piles"][number]) => (p.cards.length === 1 ? p.cards[0] : p.cards.find((c) => c.id === chosen[p.player.id]));
  const step = piles[Math.min(at, piles.length - 1)];
  if (!step) return null;
  const { player, cards } = step;
  const open = piles.findIndex((p) => !pickOf(p));
  const next = piles.slice(at + 1).findIndex((p) => !pickOf(p));
  const go = next >= 0 ? at + 1 + next : open;
  const mine = pickOf(step);
  const groups = card.type === CardType.Heist ? [{ title: "", cards }] : player.properties.filter((s) => s.cards.length > 0).map((s) => ({
    title: `${text.color(s.color)}${isSetComplete(s) ? ` · ${t.table.fullSet}` : ""}`, cards: s.cards,
  }));
  return (
    <Sheet wide title={text.name(card)} onClose={onClose} footer={
      open < 0
        ? <button type="button" className="btn btn-lg btn-block btn-primary" onClick={() => onDone(Object.fromEntries(piles.map((p) => [p.player.id, pickOf(p)!.id])))}>{fmt(m.takeN, { n: piles.length })}</button>
        : <button type="button" className="btn btn-lg btn-block btn-primary" disabled={!mine} onClick={() => setAt(go)}>{go === at ? fmt(m.takeN, { n: piles.length }) : fmt(m.nextPlayer, { name: piles[go].player.name })}</button>
    }>
      <div className="who-tabs" role="tablist">
        {piles.map((p, i) => {
          const pick = pickOf(p);
          return (
            <button key={p.player.id} type="button" role="tab" aria-selected={i === at} className="who-tab" onClick={() => setAt(i)}>
              <HouseMark look={lookOf(state.players, p.player.id)} size={24} />
              <span><strong>{p.player.name}</strong><small>{pick ? text.name(pick) : t.table.choosing}</small></span>
              {pick && <Check size={18} strokeWidth={3} aria-hidden="true" />}
            </button>
          );
        })}
      </div>
      <p className="sheet-p" role="status">{fmt(m.pickFrom, { name: player.name })}</p>
      {groups.map((g, i) => (
        <div key={i}>
          {g.title && <h3 className="sheet-h small">{g.title}</h3>}
          <div className="card-row">
            {g.cards.map((c) => <GameCard key={c.id} card={c} width={84} selected={mine?.id === c.id} onClick={() => setChosen((all) => ({ ...all, [player.id]: c.id }))} />)}
          </div>
        </div>
      ))}
    </Sheet>
  );
}

/** One colour, taken from everyone. Each tile says who would lose how much. */
export function AnyColorSheet({ card, me, targets, onClose, onDone }: {
  card: Card;
  me: ClientPlayer;
  targets: Targets;
  onClose: () => void;
  onDone: (color: PropertyColor) => void;
}) {
  const text = useCardText();
  const m = text.t.modes;
  const [picked, setPicked] = useState<PropertyColor | null>(null);
  const rows = COLORS.map((color) => {
    const from = targets.piles.map(({ player, cards }) => ({ name: player.name, n: cards.filter((c) => c.colors?.includes(color)).length })).filter((r) => r.n > 0);
    return { color, from, n: from.reduce((sum, r) => sum + r.n, 0), own: me.properties.filter((s) => s.color === color).reduce((sum, s) => sum + s.cards.length, 0) };
  }).sort((a, b) => b.n - a.n);
  const row = rows.find((r) => r.color === picked && r.n > 0);
  return (
    <Sheet title={text.name(card)} onClose={onClose} footer={
      <button type="button" className="btn btn-lg btn-block btn-primary" disabled={!row} onClick={() => row && onDone(row.color)}>{row ? `${text.color(row.color)}: ${fmt(m.takeN, { n: row.n })}` : text.t.game.selectColor}</button>
    }>
      <p className="sheet-p">{m.superHelp} {m.superWilds}</p>
      <div className="stack">
        {rows.map((r) => (
          <button key={r.color} type="button" className="choice color-line" aria-pressed={picked === r.color} disabled={!r.n} onClick={() => setPicked(r.color)}>
            <span className="color-name" style={{ background: PROPERTY_COLOR_HEX[r.color], color: PROPERTY_COLOR_FG[r.color] }}>{text.color(r.color)}<small dir="ltr">{r.own}/{SET_SIZE[r.color]}</small></span>
            <span>{r.n ? r.from.map((f) => `${f.name} ${f.n}`).join(comma()) : m.nobodyHas}</span>
            {picked === r.color && r.n > 0 && <Check size={20} strokeWidth={3} aria-hidden="true" />}
          </button>
        ))}
      </div>
    </Sheet>
  );
}
