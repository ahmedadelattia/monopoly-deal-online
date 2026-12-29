import type { ClientGameState, GameEvent } from "../../types/game";
import { useCardText } from "../../utils/card-text";
import { CardBack, GameCard, MiniCards } from "../cards/GameCard";
import { eventText } from "./rules";

const SHOW_CARDS: GameEvent["kind"][] = ["payment", "slyDeal", "forceDeal", "dealBreaker", "played", "discarded"];

/** Where the news starts for this player: the first turn after their last one.
 *  0 when that is no longer in the list, or for someone who only watches. */
function newsFrom(events: GameEvent[], playerId: string, playing: boolean): number {
  const mine = events.filter((e) => e.kind === "turnStarted" && e.actorId === playerId);
  const last = mine.at(playing ? -2 : -1);
  return last ? (events.find((e) => e.id > last.id && e.kind === "turnStarted")?.id ?? 0) : 0;
}

/** The newest first, with everything since this player's last turn on top. */
export function EventLog({ state, playerId }: { state: ClientGameState; playerId: string }) {
  const text = useCardText();
  const x = text.t.table;
  const events = state.events ?? [];
  const from = newsFrom(events, playerId, state.turn?.playerId === playerId);
  const list = (part: GameEvent[]) => (
    <ol className="log">
      {[...part].reverse().map((e) => (
        <li key={e.id} className={e.kind === "turnStarted" ? "turn" : undefined}>
          {eventText(e, state.players, text)}
          {SHOW_CARDS.includes(e.kind) && !!e.cards?.length && (
            <div style={{ marginTop: 4 }}><MiniCards cards={e.cards} /></div>
          )}
        </li>
      ))}
    </ol>
  );
  const news = events.filter((e) => e.id >= from);
  const before = events.filter((e) => e.id < from);
  if (!from || !before.length) return list(events);
  return (
    <>
      <h3 className="sheet-h">{x.sinceLast}</h3>
      {list(news)}
      <h3 className="sheet-h">{x.earlier}</h3>
      {list(before)}
    </>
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
