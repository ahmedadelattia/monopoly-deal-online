import type { ClientGameState, GameEvent } from "../../types/game";
import { useCardText } from "../../utils/card-text";
import { CardBack, GameCard, MiniCards } from "../cards/GameCard";
import { eventText } from "./rules";

const SHOW_CARDS: GameEvent["kind"][] = ["payment", "slyDeal", "forceDeal", "dealBreaker", "played", "discarded"];

export function EventLog({ state }: { state: ClientGameState }) {
  const text = useCardText();
  const events = [...(state.events ?? [])].reverse();
  return (
    <ol className="log">
      {events.map((e) => (
        <li key={e.id} className={e.kind === "turnStarted" ? "turn" : undefined}>
          {eventText(e, state.players, text)}
          {SHOW_CARDS.includes(e.kind) && !!e.cards?.length && (
            <div style={{ marginTop: 4 }}><MiniCards cards={e.cards} /></div>
          )}
        </li>
      ))}
    </ol>
  );
}

export function Piles({ state, width = 78 }: { state: ClientGameState; width?: number }) {
  const { t } = useCardText();
  const top = state.discardPile.at(-1);
  return (
    <div style={{ display: "flex", gap: 16 }}>
      <figure style={{ margin: 0 }}>
        <CardBack width={width} />
        <figcaption style={{ marginTop: 5, fontSize: 14, fontWeight: 600 }}>{t.game.deck}: {state.deckCount}</figcaption>
      </figure>
      <figure style={{ margin: 0 }}>
        {top ? <GameCard card={top} width={width} /> : <div style={{ width, height: width * 1.46, border: "2px dashed currentColor", borderRadius: 6, opacity: 0.5 }} />}
        <figcaption style={{ marginTop: 5, fontSize: 14, fontWeight: 600 }}>{t.game.discardPile}: {state.discardPile.length}</figcaption>
      </figure>
    </div>
  );
}
