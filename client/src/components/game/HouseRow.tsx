import { useRef, type KeyboardEvent } from "react";
import { ArrowDown, ArrowUp, TriangleAlert } from "lucide-react";
import {
  PROPERTY_COLOR_HEX, PropertyColor, SET_SIZE, completeSetCount, isSetComplete,
  type ClientGameState, type ClientPlayer, type PropertySet,
} from "../../types/game";
import { fmt } from "../../i18n/format";
import { useCardText } from "../../utils/card-text";
import type { Delivery } from "../../utils/deliveries";
import { useWidth } from "../../hooks/useWidth";
import { FitText } from "../cards/FitText";
import { lookOf } from "../town/looks";
import { isOneAway } from "./rules";

/** Set progress at a glance: a place per card, or one square per set when
 *  there are many. A finished set is solid; an unfinished one is half filled. */
function Marks({ sets }: { sets: PropertySet[] }) {
  const shown = sets.filter((s) => s.cards.length > 0 && s.color !== PropertyColor.Unassigned).sort((a, b) => Number(isSetComplete(b)) - Number(isSetComplete(a)));
  if (shown.length > 5) {
    return <span className="marks many">{shown.map((s, i) => <i key={i} className={isSetComplete(s) ? "on" : "part"} style={{ "--c": PROPERTY_COLOR_HEX[s.color] } as React.CSSProperties} />)}</span>;
  }
  return (
    <span className="marks">
      {shown.map((s, i) => (
        <span key={i} style={{ "--c": PROPERTY_COLOR_HEX[s.color] } as React.CSSProperties}>
          {Array.from({ length: SET_SIZE[s.color] }, (_, n) => <i key={n} className={n < s.cards.length ? "on" : ""} />)}
        </span>
      ))}
    </span>
  );
}

/** Every opponent, always in sight. Tap one to go to their house. */
export function HouseRow({ state, players, shown, joined, delivery, onGo }: {
  state: ClientGameState;
  players: ClientPlayer[];
  /** Ids of the houses in front. */
  shown: string[];
  /** The chosen tab reaches down to its house. */
  joined: boolean;
  delivery: Delivery | null;
  onGo: (seat: number) => void;
}) {
  const text = useCardText();
  const { t } = text;
  const [ref, width] = useWidth<HTMLDivElement>(360);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const each = (width - 6 * (players.length - 1)) / Math.max(1, players.length);
  const wide = each > 150;
  const onKey = (e: KeyboardEvent, i: number) => {
    const rtl = document.documentElement.dir === "rtl" ? -1 : 1;
    const by = { ArrowRight: rtl, ArrowLeft: -rtl }[e.key];
    if (!by) return;
    e.preventDefault();
    const next = (i + by + players.length) % players.length;
    onGo(next);
    tabs.current[next]?.focus();
  };
  return (
    <div ref={ref} className="house-row" data-joined={joined || undefined} role="tablist" aria-label={t.table.others}>
      {players.map((p, i) => {
        const look = lookOf(state.players, p.id);
        const sets = completeSetCount(p, state.settings.allowDuplicateSets);
        const playing = state.turn?.playerId === p.id;
        const away = !p.connected;
        const near = isOneAway(p, state.settings);
        const count = away ? t.table.away : fmt(t.table.setsProgress, { n: sets, max: state.settings.setsToWin });
        const says = playing ? t.table.playing : near && each > 128 ? t.table.oneSetAway : "";
        const sends = delivery?.parcels.find((x) => x.playerId === p.id);
        const gets = delivery?.toId === p.id && delivery.kind !== "justSayNo" && delivery.kind !== "nothing";
        const moved = delivery?.parcels.reduce((k, x) => k + x.cards.length, 0) ?? 0;
        const total = delivery?.parcels.reduce((n, x) => n + x.amount, 0) ?? 0;
        return (
          <button
            key={p.id} ref={(el) => { tabs.current[i] = el; }} type="button" role="tab" id={`tab-${p.id}`} className="house-tab"
            aria-selected={shown.includes(p.id)} tabIndex={shown[0] === p.id || (!shown.length && i === 0) ? 0 : -1} data-turn={playing || undefined} data-near={near || undefined}
            aria-label={[p.name, count, playing && t.table.playing, near && t.table.oneSetAway].filter(Boolean).join(", ")}
            style={{ "--wall": look.wall, "--roof": look.color } as React.CSSProperties} onClick={() => onGo(i)} onKeyDown={(e) => onKey(e, i)}
          >
            <span className="house-flag" data-says={says || undefined}>{says && <FitText font="--font-ui" width={each - 8} height={15} max={12} min={9} maxLines={1}>{says}</FitText>}</span>
            <FitText font="--font-sign" width={each - 8} height={22} max={wide ? 24 : 22} min={12} maxLines={1}>{p.name}</FitText>
            <span className="house-count" data-near={near || undefined}>
              {near && <TriangleAlert size={12} aria-hidden="true" />}
              <FitText font="--font-ui" width={each - (near ? 24 : 10)} height={16} max={wide ? 14.5 : 13} min={9} maxLines={1}>{count}</FitText>
            </span>
            <Marks sets={p.properties} />
            {(sends || gets) && (
              <span className={`house-moves${gets ? " in" : ""}`} dir="ltr">
                {gets ? <ArrowDown size={14} aria-hidden="true" /> : <ArrowUp size={14} aria-hidden="true" />}
                {(gets ? total : sends?.amount) ? `${gets ? total : sends?.amount}M` : Array.from({ length: Math.min(4, sends?.cards.length || moved) }, (_, k) => <i key={k} />)}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
