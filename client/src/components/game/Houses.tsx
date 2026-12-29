import { useCallback, useEffect, useRef, useState } from "react";
import { animate, motion, useMotionValue, useReducedMotion } from "framer-motion";
import { Check, ChevronLeft, ChevronRight } from "lucide-react";
import { completeSetCount, type Card, type ClientGameState, type ClientPlayer, type PropertySet } from "../../types/game";
import { useCardText } from "../../utils/card-text";
import { comma, fmt } from "../../i18n/format";
import { HouseView } from "../../utils/house-view";
import { useHoldings } from "../../hooks/useHoldings";
import { useHouse } from "../../hooks/useHouse";
import { useBox } from "../../hooks/useBox";
import { FitText } from "../cards/FitText";
import { Roof } from "../town/House";
import { lookOf } from "../town/looks";
import { Holdings } from "./Holdings";
import { HOUSE_SIDES, NEAR, cardRoom, houseTrim, peekOf, roofOf, shareStreet } from "./house-size";
import { MIN_CARD, wholeHeight } from "./holdings";
import { DeliveryMark } from "./DeliveryMark";
import type { Delivery } from "../../utils/deliveries";
import type { Picking } from "./Pile";
import { Chips } from "./Chips";
import { holdersOf } from "./no-mercy";
import { isOneAway, setCards } from "./rules";

interface HouseProps {
  state: ClientGameState;
  player: ClientPlayer;
  width: number;
  height: number;
  front: boolean;
  low: boolean;
  fresh: Set<string>;
  /** There is no row of names above, so the sign says it all. */
  rich: boolean;
  /** Several houses are in sight, so the one playing is marked. */
  marked: boolean;
  delivery: Delivery | null;
  /** This whole house can be picked. */
  choose?: Choosing;
  pick?: Picking;
  /** Ways to the houses that are out of sight. */
  back?: () => void;
  on?: () => void;
  onOpen: (title: string, cards: Card[], player: ClientPlayer) => void;
  onChips?: (player: ClientPlayer) => void;
}

/** Picking a person instead of a card. */
export interface Choosing { on: boolean; onChoose: () => void }

/** One player's house with everything they own in it. */
function PlayerHouse({ state, player, width, height, front, low, rich, marked, delivery, choose, fresh, pick, back, on, onOpen, onChips }: HouseProps) {
  const text = useCardText();
  const x = text.t.table;
  const look = lookOf(state.players, player.id);
  const { roof, sign } = roofOf(low, rich);
  const trim = houseTrim(low, rich);
  const inner = width - HOUSE_SIDES;
  const plan = useHoldings(player.properties, player.bank, { width: inner, height: height - trim, max: Math.max(196, Math.min(280, Math.round(height * 0.36))), min: MIN_CARD });
  // Said on the house too when that costs no card its place.
  const near = isOneAway(player, state.settings) && plan.height + NEAR <= height - trim;
  const holders = [...new Set(holdersOf(player))].map((id) => state.players.find((p) => p.id === id)?.name ?? "");
  const owes = holders.length > 0 && plan.height + NEAR * (near ? 2 : 1) <= height - trim;
  const chips = <Chips state={state} player={player} size={rich ? 18 : 17} onOpen={onChips && (() => onChips(player))} />;
  const playing = state.turn?.playerId === player.id;
  const room = width - (back ? 40 : 10) - (on ? 40 : 10) - (player.debtChips && !rich ? 60 : 0);
  const hand = fmt(x.inHand, { n: player.hand?.length ?? player.handCount });
  const sets = fmt(x.setsProgress, { n: completeSetCount(player, state.settings.allowDuplicateSets), max: state.settings.setsToWin });
  const oneAway = isOneAway(player, state.settings);
  return (
    <section
      className="home" id={front ? `house-${player.id}` : undefined} role={front && !rich ? "tabpanel" : undefined} data-turn={(marked && playing) || undefined}
      aria-label={fmt(x.cardsOf, { name: player.name })} style={{ width, height }}
    >
      <Roof look={look} height={roof} />
      {rich ? (
        <header className="home-sign rich" style={{ background: look.color, height: sign }}>
          <div>
            <h2><FitText font="--font-sign" align="start" width={(room - 8) * 0.64} height={26} max={25} min={14} maxLines={1}>{player.name}</FitText></h2>
            <p>
              <span className={oneAway ? "tag tag-warn" : undefined}>{oneAway ? text.t.modes.oneToWin : sets}</span>
              <span>{player.connected ? hand : x.away}</span>
              {chips}
            </p>
          </div>
          {playing && <strong className="home-playing">{x.playing}</strong>}
          <DeliveryMark delivery={delivery} playerId={player.id} />
        </header>
      ) : (
        <header className="home-sign" style={{ background: look.color, height: sign }}>
          {back && <button type="button" className="icon-btn" onClick={back} aria-label={text.t.ui.previousOpponent}><ChevronLeft size={24} className="flip-rtl" /></button>}
          <h2><FitText font="--font-sign" width={room * 0.62} height={sign - 5} max={25} min={14} maxLines={1}>{fmt(x.cardsOf, { name: player.name })}</FitText></h2>
          <FitText font="--font-ui" width={room * 0.34} height={sign - 5} max={15} min={11} maxLines={2}>{hand}</FitText>
          {chips}
          {on && <button type="button" className="icon-btn" onClick={on} aria-label={text.t.ui.nextOpponent}><ChevronRight size={24} className="flip-rtl" /></button>}
        </header>
      )}
      {near && <strong className="home-near" style={{ height: NEAR }}>{x.oneSetAway}</strong>}
      {owes && <strong className="home-near owes" style={{ height: NEAR }}><FitText font="--font-ui" width={width - 26} height={NEAR - 3} max={14} min={10} maxLines={1}>{fmt(text.t.modes.owes, { names: holders.join(comma()) })}</FitText></strong>}
      <div className="home-wall" style={{ background: look.wall }}>
        <Holdings
          plan={plan} bank={player.bank} width={inner} fresh={fresh} pick={pick}
          onOpenSet={pick ? undefined : (s: PropertySet) => onOpen(text.color(s.color), setCards(s), player)}
          onOpenBank={() => onOpen(text.t.common.bank, player.bank, player)}
        />
      </div>
      {choose && (
        <button type="button" className="home-choose" aria-pressed={choose.on} aria-label={player.name} onClick={choose.onChoose}>
          {choose.on && <Check strokeWidth={3.5} aria-hidden="true" />}
        </button>
      )}
    </section>
  );
}

/** The street of opponents, one house in front at a time. Swipe, use the
 *  arrows, or tap a name above. Each end leads round to the other. */
export function Houses({ state, players, view, across, low, rich, delivery, fresh, pickFor, chooseFor, onOpen, onChips }: {
  state: ClientGameState;
  players: ClientPlayer[];
  view: HouseView;
  /** How many whole houses to show beside each other. */
  across: number;
  /** A short screen. */
  low: boolean;
  rich: boolean;
  delivery: Delivery | null;
  fresh: Set<string>;
  chooseFor?: (player: ClientPlayer) => Choosing | undefined;
  pickFor?: (player: ClientPlayer) => Picking | undefined;
  onOpen: HouseProps["onOpen"];
  onChips?: HouseProps["onChips"];
}) {
  const text = useCardText();
  const still = useReducedMotion();
  const place = useHouse(view);
  const [ref, box] = useBox<HTMLDivElement>(390, 330);
  const n = players.length;
  const moves = n > across;
  const peek = peekOf(moves, across);
  const step = (box.width - peek * 2) / across;
  // When everyone is in sight, houses with more in them may be wider.
  const cards = box.height - houseTrim(low, rich);
  const widths = moves ? [] : shareStreet(box.width - peek * 2, n, (seat, width) =>
    wholeHeight(players[seat].properties, players[seat].bank, cardRoom(width), text.name, `${text.t.common.bank} 10M`) <= cards);
  const edge = (box.width - widths.reduce((a, b) => a + b, 0)) / 2;
  const rtl = document.documentElement.dir === "rtl" ? -1 : 1;
  // When every house is in sight the street stays where it is.
  const at = moves ? -place * step * rtl : 0;
  const x = useMotionValue(at);
  const last = useRef({ step, place });
  const dragged = useRef(false);

  useEffect(() => {
    const slid = last.current.place !== place;
    last.current = { step, place };
    if (!slid || still) { x.set(at); return; }
    const run = animate(x, at, { duration: 0.42, ease: [0.16, 1, 0.3, 1] });
    return () => run.stop();
  }, [at, place, step, still, x]);

  const by = useCallback((d: number) => view.step(d), [view]);
  const [moving, setMoving] = useState(false);
  // One more on either side, so that a swipe never uncovers a gap.
  const places = moves ? Array.from({ length: across + 2 }, (_, i) => place - 1 + i) : Array.from({ length: n }, (_, i) => i);

  return (
    <div
      ref={ref} className="houses" data-moving={moving || undefined}
      onPointerDownCapture={() => { dragged.current = false; view.touch(true); }} onPointerUpCapture={() => view.touch(false)} onPointerCancelCapture={() => { if (!moving) view.touch(false); }}
      onClickCapture={(e) => { if (dragged.current) { e.stopPropagation(); e.preventDefault(); } }}
    >
      <p className="sr-only" aria-live="polite">{moves && fmt(text.t.table.cardsOf, { name: players[HouseView.seat(place, n)]?.name ?? "" })}</p>
      <motion.div
        className="houses-row" style={{ x }} drag={moves ? "x" : false} dragMomentum={false} dragElastic={1}
        onDragStart={() => { dragged.current = true; setMoving(true); view.touch(true); }}
        onDragEnd={(_, info) => {
          setMoving(false);
          view.touch(false);
          const far = -info.offset.x * rtl;
          const fast = -info.velocity.x * rtl;
          const go = far > step * 0.22 || fast > 420 ? 1 : far < -step * 0.22 || fast < -420 ? -1 : 0;
          if (go) by(go);
          else animate(x, at, { duration: still ? 0 : 0.26, ease: [0.16, 1, 0.3, 1] });
        }}
      >
        {places.map((i) => {
          const player = players[HouseView.seat(i, n)];
          const front = !moves || (i >= place && i < place + across);
          const width = moves ? step : widths[i];
          const before = moves ? peek + i * step : edge + widths.slice(0, i).reduce((a, b) => a + b, 0);
          return (
            <div key={moves ? i : player.id} className="houses-slot" inert={!front} style={{ left: rtl === 1 ? before : box.width - before - width, width }}>
              <PlayerHouse
                state={state} player={player} width={width - 8} height={box.height} front={front} low={low} rich={rich} marked={across > 1} delivery={delivery} fresh={fresh}
                pick={pickFor?.(player)} choose={front ? chooseFor?.(player) : undefined}
                back={moves && i === place ? () => by(-1) : undefined} on={moves && i === place + across - 1 ? () => by(1) : undefined} onOpen={onOpen} onChips={onChips}
              />
            </div>
          );
        })}
      </motion.div>
    </div>
  );
}
