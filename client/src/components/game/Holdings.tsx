import { motion, useReducedMotion } from "framer-motion";
import { CardType, PropertyColor, bankTotal, isSetComplete, type Card, type PropertySet } from "../../types/game";
import { useCardText } from "../../utils/card-text";
import { GameCard } from "../cards/GameCard";
import { MONEY_GROUND } from "../cards/paint";
import { NOTE_H, type Note, type Plan } from "./holdings";
import { SetStack, type Picking, type StackProps } from "./Pile";
import { ScrollArea } from "./ScrollArea";

export function NoteCard({ note, scale = 1, fresh }: { note: Note; scale?: number; fresh?: Set<string> }) {
  const { card, count, width } = note;
  const isNew = fresh?.has(card.id) ? " fresh" : "";
  if (card.type !== CardType.Money) {
    return <span className="note-named"><GameCard card={card} width={width - (count > 1 ? 20 : 0)} form="compact" className={isNew.trim()} style={scale > 1 ? { height: Math.round(34 * scale) } : undefined} />{count > 1 && <b dir="ltr">x{count}</b>}</span>;
  }
  return <span className={`note${isNew}`} role="img" aria-label={`${card.value}M${count > 1 ? ` x${count}` : ""}`} style={{ width, height: Math.round(NOTE_H * scale), fontSize: 14 * scale, background: MONEY_GROUND[card.value] }}>{card.value}M{count > 1 && <> x{count}</>}</span>;
}

export function Bank({ bank, notes, scale, row, width, fresh, dropId, onOpen }: {
  bank: Card[];
  notes: Note[];
  scale: number;
  row: boolean;
  width: number;
  fresh: Set<string>;
  dropId?: string;
  onOpen?: () => void;
}) {
  const { t } = useCardText();
  const title = <strong className="bank-title" style={{ fontSize: 15 * Math.min(scale, 1.3) }}>{t.common.bank} <span dir="ltr">{bankTotal({ bank })}M</span></strong>;
  const body = row
    ? <>{title}{notes.map((n) => <NoteCard key={n.card.id} note={n} scale={scale} fresh={fresh} />)}</>
    : <><span className="bank-notes">{notes.map((n) => <NoteCard key={n.card.id} note={n} scale={scale} fresh={fresh} />)}</span>{title}</>;
  const props = { className: `bank${row ? " row" : ""}`, "data-touch-drop": dropId, style: { width } };
  return onOpen && bank.length > 0 ? <button type="button" {...props} onClick={onOpen}>{body}</button> : <div {...props}>{body}</div>;
}

/** Everything a player has on the table. */
export function Holdings({ plan, bank, width, fresh, pick, drops, onOpenSet, onOpenBank, onDragWild, extra }: {
  plan: Plan;
  bank: Card[];
  width: number;
  fresh: Set<string>;
  pick?: Picking;
  /** Cards may be dropped here. */
  drops?: boolean;
  onOpenSet?: (set: PropertySet) => void;
  onOpenBank?: () => void;
  onDragWild?: StackProps["onDragCard"];
  extra?: React.ReactNode;
}) {
  const still = useReducedMotion();
  const { t } = useCardText();
  const bankProps = { bank, notes: plan.notes, scale: plan.scale, fresh, dropId: drops ? "bank" : undefined, onOpen: onOpenBank };
  const inside = (
    <motion.div key={plan.style} className="holdings" data-style={plan.style} initial={still ? false : { opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}>
      <div className="holdings-columns">
        {plan.columns.map((items, i) => items.length > 0 && (
          <div key={i} className="holdings-column" style={{ width: plan.column, gap: plan.gap }}>
            {items.map((item) => item.kind === "bank" ? <Bank key="bank" {...bankProps} row={false} width={plan.column} /> : (
              <SetStack
                key={item.key} set={item.set} width={plan.card} column={plan.column} fresh={fresh} pick={pick}
                style={plan.fold && isSetComplete(item.set) && item.set.color !== PropertyColor.Unassigned ? "folded" : plan.style}
                dropId={drops ? `set:${item.set.color}` : undefined} onOpen={onOpenSet && (() => onOpenSet(item.set))} onDragCard={onDragWild}
              />
            ))}
          </div>
        ))}
        {extra}
      </div>
      {!drops && plan.columns.every((c) => c.length === 0) && <p className="holdings-none">{t.game.noProperties}</p>}
      {plan.bankRow && <Bank {...bankProps} row width={width} />}
    </motion.div>
  );
  return plan.overflow ? <ScrollArea style={{ height: "100%" }}>{inside}</ScrollArea> : inside;
}
