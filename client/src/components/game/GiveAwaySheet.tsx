import { useState, type ReactNode } from "react";
import type { Card, ClientGameState, ClientPlayer, PendingAction } from "../../types/game";
import { useCardText } from "../../utils/card-text";
import { fmt } from "../../i18n/format";
import { Sheet } from "../common/Sheet";
import { GameCard } from "../cards/GameCard";
import { ColorTag } from "../cards/ColorTag";
import { lookOf } from "../town/looks";
import { movingShacks, tableCards } from "./no-mercy";
import { stakeText } from "./rules";

export interface GiveAway { keepCardId: string; gifts: Record<string, string> }

/** Repossession and Tax Collector: keep one card, then hand out the others.
 *  Every card keeps its place while names are put on it. */
export function GiveAwaySheet({ state, me, action, title, clock, noButton, onGive }: {
  state: ClientGameState;
  me: ClientPlayer;
  action: PendingAction;
  title: string;
  clock: ReactNode;
  noButton: ReactNode;
  onGive: (gift: GiveAway) => void;
}) {
  const text = useCardText();
  const { t } = text;
  const m = t.modes;
  const table = action.type === "repossession";
  const pile = table ? tableCards(me) : me.bank;
  const present = state.players.filter((p) => p.id !== me.id && p.connected !== false);
  const people = present.length ? present : state.players.filter((p) => p.id !== me.id);
  const [kept, setKept] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);
  const [to, setTo] = useState<Record<string, string>>({});
  const [name, setName] = useState(people[0]?.id ?? "");
  const [shackTo, setShackTo] = useState<Record<string, string>>({});
  const keep = pile.find((c) => c.id === kept);
  const rest = pile.filter((c) => c !== keep);
  const only = people.length === 1 ? people[0].id : null;
  const whose = (c: Card) => only ?? to[c.id];
  const shacks = (table && keep ? movingShacks(me, keep.id) : []).map((s) => {
    const options = [...new Set(s.companions.map(whose).filter(Boolean))];
    const picked = shackTo[s.shack.id];
    return { ...s, options, goes: options.includes(picked) ? picked : options.length === 1 ? options[0] : undefined };
  });
  const given = rest.filter(whose).length;
  const ready = !!keep && given === rest.length && shacks.every((s) => s.goes);
  const nameOf = (id: string) => state.players.find((p) => p.id === id)?.name ?? "";
  const colorOf = (id: string) => lookOf(state.players, id).color;
  const give = () => keep && onGive({
    keepCardId: keep.id,
    gifts: Object.fromEntries([...rest.map((c) => [c.id, whose(c)]), ...shacks.map((s) => [s.shack.id, s.goes])]),
  });
  const person = (id: string, on: boolean, act: () => void, extra = "") => (
    <button key={id} type="button" className="who-pick" aria-pressed={on} style={{ background: colorOf(id) }} onClick={act}>{nameOf(id)}{extra}</button>
  );

  if (!sharing || !keep) {
    return (
      <Sheet wide aside={clock} title={title} footer={
        <div className="foot-row">
          <button type="button" className="btn btn-lg btn-block btn-primary" disabled={!keep} onClick={() => (only && shacks.every((s) => s.goes) ? give() : setSharing(true))}>
            {only ? fmt(m.giveN, { n: Math.max(0, pile.length - 1) }) : t.common.next}
          </button>
          {noButton}
        </div>
      }>
        <p className="sheet-p">{stakeText(action, nameOf(action.sourcePlayerId), pile.length, text)}</p>
        <h3 className="sheet-h small">{m.keepOne}</h3>
        <div className="card-row">
          {pile.map((c) => <GameCard key={c.id} card={c} width={84} selected={kept === c.id} onClick={() => setKept(c.id)} />)}
        </div>
      </Sheet>
    );
  }
  return (
    <Sheet wide aside={clock} title={title} footer={
      <>
        <div className="pay-line" role="status">
          <strong>{fmt(m.given, { n: given, total: rest.length })}</strong>
          {given < rest.length && <button type="button" className="btn btn-secondary" onClick={() => setTo((all) => Object.fromEntries(rest.map((c) => [c.id, all[c.id] ?? name])))}>{fmt(m.restTo, { name: nameOf(name) })}</button>}
        </div>
        <div className="foot-row">
          <button type="button" className="btn btn-lg btn-secondary" onClick={() => setSharing(false)}>{t.common.back}</button>
          <button type="button" className="btn btn-lg btn-block btn-primary" disabled={!ready} onClick={give}>{fmt(m.giveN, { n: rest.length })}</button>
        </div>
      </>
    }>
      {!only && (
        <div className="who-bar">
          <p className="sheet-p">{m.shareOut}</p>
          <div className="who-row">{people.map((p) => person(p.id, name === p.id, () => setName(p.id), ` ${rest.filter((c) => whose(c) === p.id).length}`))}</div>
        </div>
      )}
      <div className="card-row">
        {rest.map((c) => {
          const id = whose(c);
          return (
            <div key={c.id} className="given" style={{ width: 84 }}>
              <GameCard card={c} width={84} onClick={only ? undefined : () => setTo((all) => ({ ...all, [c.id]: name }))} />
              <span style={id ? { background: colorOf(id), color: "#fff" } : undefined}>{id ? nameOf(id) : "?"}</span>
            </div>
          );
        })}
      </div>
      {shacks.filter((s) => s.options.length > 1).map((s) => (
        <div key={s.shack.id}>
          <p className="sheet-p why" style={{ marginTop: 12 }}>{fmt(m.shackTo, { color: text.color(s.color) })} <ColorTag color={s.color} /></p>
          <div className="who-row">{s.options.map((id) => person(id, s.goes === id, () => setShackTo((all) => ({ ...all, [s.shack.id]: id }))))}</div>
        </div>
      ))}
      <h3 className="sheet-h small">{m.keeping}</h3>
      <div className="card-row"><GameCard card={keep} width={84} /></div>
    </Sheet>
  );
}
