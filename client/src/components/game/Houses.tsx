import { useCallback, useEffect, useRef, useState } from "react";
import { animate, motion, useMotionValue, useReducedMotion } from "framer-motion";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Card, ClientGameState, ClientPlayer, PropertySet } from "../../types/game";
import { useCardText } from "../../utils/card-text";
import { fmt } from "../../i18n/format";
import { HouseView } from "../../utils/house-view";
import { useHoldings } from "../../hooks/useHoldings";
import { useHouse } from "../../hooks/useHouse";
import { useBox } from "../../hooks/useBox";
import { FitText } from "../cards/FitText";
import { Roof } from "../town/House";
import { lookOf } from "../town/looks";
import { Holdings } from "./Holdings";
import { HOUSE_SIDES, NEAR, houseTrim, housesAcross, peekOf, roofOf } from "./house-size";
import { MIN_CARD } from "./holdings";
import type { Picking } from "./Pile";
import { isOneAway } from "./rules";

interface HouseProps {
  state: ClientGameState;
  player: ClientPlayer;
  width: number;
  height: number;
  front: boolean;
  low: boolean;
  fresh: Set<string>;
  pick?: Picking;
  onBy?: (by: number) => void;
  onOpen: (title: string, cards: Card[], player: ClientPlayer) => void;
}

/** One player's house with everything they own in it. */
function PlayerHouse({ state, player, width, height, front, low, fresh, pick, onBy, onOpen }: HouseProps) {
  const text = useCardText();
  const x = text.t.table;
  const look = lookOf(state.players, player.id);
  const { roof, sign } = roofOf(low);
  const trim = houseTrim(low);
  const inner = width - HOUSE_SIDES;
  const plan = useHoldings(player.properties, player.bank, { width: inner, height: height - trim, max: Math.max(196, Math.min(280, Math.round(height * 0.36))), min: MIN_CARD });
  // Said on the house too when that costs no card its place.
  const near = isOneAway(player, state.settings) && plan.height + NEAR <= height - trim;
  const arrow = onBy ? 40 : 10;
  const hand = fmt(x.inHand, { n: player.hand?.length ?? player.handCount });
  return (
    <section className="home" id={front ? `house-${player.id}` : undefined} role={front ? "tabpanel" : undefined} aria-label={fmt(x.cardsOf, { name: player.name })} style={{ width, height }}>
      <Roof look={look} height={roof} />
      <header className="home-sign" style={{ background: look.color, height: sign }}>
        {onBy && <button type="button" className="icon-btn" onClick={() => onBy(-1)} aria-label={text.t.ui.previousOpponent}><ChevronLeft size={24} className="flip-rtl" /></button>}
        <h2><FitText font="--font-sign" width={(width - arrow * 2) * 0.62} height={sign - 5} max={25} min={14} maxLines={1}>{fmt(x.cardsOf, { name: player.name })}</FitText></h2>
        <FitText font="--font-ui" width={(width - arrow * 2) * 0.34} height={sign - 5} max={15} min={11} maxLines={2}>{hand}</FitText>
        {onBy && <button type="button" className="icon-btn" onClick={() => onBy(1)} aria-label={text.t.ui.nextOpponent}><ChevronRight size={24} className="flip-rtl" /></button>}
      </header>
      {near && <strong className="home-near" style={{ height: NEAR }}>{x.oneSetAway}</strong>}
      <div className="home-wall" style={{ background: look.wall }}>
        <Holdings
          plan={plan} bank={player.bank} width={inner} fresh={fresh} pick={pick}
          onOpenSet={pick ? undefined : (s: PropertySet) => onOpen(text.color(s.color), [...s.cards, s.house, s.hotel].filter((c): c is Card => !!c), player)}
          onOpenBank={() => onOpen(text.t.common.bank, player.bank, player)}
        />
      </div>
    </section>
  );
}

/** The street of opponents, one house in front at a time. Swipe, use the
 *  arrows, or tap a name above. Each end leads round to the other. */
export function Houses({ state, players, view, low, fresh, pickFor, onOpen }: {
  state: ClientGameState;
  players: ClientPlayer[];
  view: HouseView;
  /** A short screen. */
  low: boolean;
  fresh: Set<string>;
  pickFor?: (player: ClientPlayer) => Picking | undefined;
  onOpen: HouseProps["onOpen"];
}) {
  const text = useCardText();
  const still = useReducedMotion();
  const place = useHouse(view);
  const [ref, box] = useBox<HTMLDivElement>(390, 330);
  const n = players.length;
  const across = housesAcross(box.width, n);
  const moves = n > across;
  const peek = peekOf(moves);
  const step = (box.width - peek * 2) / across;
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
          return (
            <div key={moves ? i : player.id} className="houses-slot" inert={!front} style={{ left: rtl === 1 ? peek + i * step : box.width - peek - (i + 1) * step, width: step }}>
              <PlayerHouse
                state={state} player={player} width={step - 8} height={box.height} front={front} low={low} fresh={fresh}
                pick={pickFor?.(player)} onBy={moves ? by : undefined} onOpen={onOpen}
              />
            </div>
          );
        })}
      </motion.div>
    </div>
  );
}
