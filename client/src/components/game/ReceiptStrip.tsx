import { CardType, PROPERTY_COLOR_FG, PROPERTY_COLOR_HEX, type Card, type ClientGameState } from "../../types/game";
import type { Receipt } from "../../utils/deliveries";
import type { PayerStatus } from "../../utils/events";
import { useCardText } from "../../utils/card-text";
import { comma, fmt } from "../../i18n/format";
import { ChipArt } from "../cards/art";
import { FitText } from "../cards/FitText";
import { ACTION_GROUND, MONEY_GROUND } from "../cards/paint";
import { youSay } from "./rules";
import { lookOf } from "../town/looks";

/** One card as a chip: its colour, and its name where there is room. */
function Chip({ card, width }: { card: Card; width: number }) {
  const text = useCardText();
  const [one, two] = card.colors ?? [];
  const property = card.type === CardType.Property || card.type === CardType.PropertyWildcard;
  const split = property && !!two;
  const known = one && (card.colors?.length ?? 0) <= 2;
  const ground = !property ? (ACTION_GROUND[card.type] ?? MONEY_GROUND[card.value] ?? "#fff")
    : known ? (two ? `linear-gradient(90deg, ${PROPERTY_COLOR_HEX[one]} 50%, ${PROPERTY_COLOR_HEX[two]} 50%)` : PROPERTY_COLOR_HEX[one]) : "#fff";
  const ink = property && known ? PROPERTY_COLOR_FG[one] : "var(--ink)";
  const named = width >= 74 && card.type !== CardType.Money && !split;
  return (
    <i className="receipt-card" style={{ background: ground, color: ink, width, fontSize: Math.min(13, width * 0.55) }}>
      {width >= 15 && (named ? <FitText font="--font-card" width={width - 6} height={17} max={13} min={9} maxLines={1}>{text.name(card)}</FitText> : <b dir="ltr" data-split={split || undefined}>{card.value}M</b>)}
    </i>
  );
}

/** What a charge to several people came to: who gave which cards, and the
 *  total. It has its own row on the road, so it covers nothing. */
export function ReceiptStrip({ receipt, state, playerId, width, height }: {
  receipt: Receipt;
  state: ClientGameState;
  playerId: string;
  width: number;
  height: number;
}) {
  const text = useCardText();
  const { t } = text;
  const x = t.table;
  const nameOf = (id: string) => (id === playerId ? youSay(t.common.you) : state.players.find((p) => p.id === id)?.name ?? t.prompts.someone);
  const says = (r: PayerStatus) => (r.status === "saidNo" ? x.saidNo : r.amount ? `${r.amount}M` : r.debt ? t.modes.chip : x.nothingToPay);
  const sum = fmt(receipt.toId === playerId ? x.allPayYou : x.allPay, { name: nameOf(receipt.toId), n: receipt.total });
  const gap = 5;
  // The total is a sentence, so its cell counts for one and a half.
  const cell = Math.min(230, (width - gap * receipt.rows.length) / (receipt.rows.length + 1.5));
  const first = Math.min(cell * 1.5, 230);
  const ground = receipt.color ? PROPERTY_COLOR_HEX[receipt.color] : "#fff";
  // In a narrow cell the first name has to do.
  const short = (id: string) => (cell < 90 ? nameOf(id).split(" ")[0] : nameOf(id));
  const spoken = receipt.rows.map((r) => `${nameOf(r.playerId)} ${says(r)}${r.cards?.length ? ` (${r.cards.map((c) => text.name(c)).join(comma())})` : ""}${r.debt && r.amount ? ` + ${t.modes.chip}` : ""}`).join(comma());
  return (
    <div className="receipt" role="status" aria-label={`${sum}. ${spoken}`} style={{ gap, height }}>
      <span className="receipt-sum" style={{ width: first, background: ground, color: receipt.color ? PROPERTY_COLOR_FG[receipt.color] : "var(--ink)" }}>
        <FitText font="--font-ui" weight={700} width={first - 12} height={height - 6} max={16} min={10} maxLines={2}>{sum}</FitText>
      </span>
      {receipt.rows.map((r) => {
        const cards = r.cards ?? [];
        const each = Math.min(120, (cell - (r.debt ? 20 : 0) - 2 * (cards.length - 1)) / Math.max(1, cards.length));
        return (
          <span key={r.playerId} className="receipt-from" style={{ width: cell }}>
            <span className="receipt-name" style={{ background: lookOf(state.players, r.playerId).color }}>
              <FitText font="--font-ui" weight={700} width={cell - 8} height={20} max={15} min={9} maxLines={1}>{[short(r.playerId), r.amount ? says(r) : ""].filter(Boolean).join(" ")}</FitText>
            </span>
            <span className="receipt-cards">{!cards.length && <FitText font="--font-ui" weight={600} width={cell - 4} height={19} max={13} min={9} maxLines={1}>{says(r)}</FitText>}{cards.map((c) => <Chip key={c.id} card={c} width={cards.length > 1 && each > 60 ? Math.min(each, 100) : each > 60 && c.type === CardType.Money ? 34 : each} />)}{r.debt && <ChipArt size={18} color={lookOf(state.players, receipt.toId).color} letter={[...(state.players.find((p) => p.id === receipt.toId)?.name ?? "")][0]?.toLocaleUpperCase()} />}</span>
          </span>
        );
      })}
    </div>
  );
}
