import type { ClientGameState, GameEvent } from "../../types/game";
import { useCardText } from "../../utils/card-text";
import { CardBack, GameCard, MiniCards } from "../cards/GameCard";
import { eventText } from "./rules";

const SHOW_CARDS: GameEvent["kind"][] = ["payment", "slyDeal", "forceDeal", "dealBreaker", "played", "discarded", "debtRepaid", "heist", "marketCrash", "superSlyDeal", "toughLuck", "gaveAway"];

/** Where the news starts for this player: the first turn after their last one.
 *  0 when that is no longer in the list, or for someone who only watches. */
function newsFrom(events: GameEvent[], playerId: string, playing: boolean): number {
  const mine = events.filter((e) => e.kind === "turnStarted" && e.actorId === playerId);
  const last = mine.at(playing ? -2 : -1);
  return last ? (events.find((e) => e.id > last.id && e.kind === "turnStarted")?.id ?? 0) : 0;
}

/** The newest turn first, with everything since this player's last turn on top. */
export function EventLog({ state, playerId }: { state: ClientGameState; playerId: string }) {
  const text = useCardText();
  const x = text.t.table;
  const events = state.events ?? [];
  const from = newsFrom(events, playerId, state.turn?.playerId === playerId);
  // One block per turn, its name on top and its moves in the order they were made.
  const turns: GameEvent[][] = [];
  for (const e of events) {
    if (e.kind === "turnStarted" || !turns.length) turns.push([]);
    turns.at(-1)!.push(e);
  }
  const list = (part: GameEvent[][]) => (
    <ol className="log">
      {[...part].reverse().flat().map((e) => (
        <li key={e.id} className={e.kind === "turnStarted" ? "turn" : undefined}>
          {eventText(e, state.players, text)}
          {SHOW_CARDS.includes(e.kind) && !!e.cards?.length && (
            <div style={{ marginTop: 4 }}><MiniCards cards={e.cards} /></div>
          )}
        </li>
      ))}
    </ol>
  );
  // My own turn, while it lasts, is no news to me.
  const current = turns.at(-1);
  const own = state.turn?.playerId === playerId && current?.[0]?.kind === "turnStarted" && current[0].actorId === playerId ? current : null;
  const others = own ? turns.slice(0, -1) : turns;
  const news = others.filter((turn) => turn[0].id >= from);
  const before = others.filter((turn) => turn[0].id < from);
  if (!from || !before.length || !news.length) return list(turns);
  return (
    <>
      <h3 className="sheet-h">{x.sinceLast}</h3>
      {list(news)}
      <h3 className="sheet-h">{x.earlier}</h3>
      {list(own ? [...before, own] : before)}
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
