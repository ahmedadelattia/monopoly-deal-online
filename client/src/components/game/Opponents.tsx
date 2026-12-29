import { useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { TriangleAlert } from "lucide-react";
import {
  bankTotal,
  completeSetCount,
  type ClientGameState,
  type ClientPlayer,
  type GameSettings,
} from "../../types/game";
import { useCardText } from "../../utils/card-text";
import { fmt } from "../../i18n/format";
import type { LayoutMode } from "../../hooks/useLayout";
import { BankBlock, BankChip, SetBlock, SetChip } from "./SetBlock";
import { Sheet } from "../common/Sheet";
import { FitText } from "../cards/FitText";
import { ScrollArea } from "./ScrollArea";

const oneAway = (p: ClientPlayer, s: GameSettings) =>
  completeSetCount(p, s.allowDuplicateSets) === s.setsToWin - 1;

function Lots({ player, fresh, block }: { player: ClientPlayer; fresh: Set<string>; block: number }) {
  return (
    <div className="blocks" style={{ "--block": `${block}px` } as React.CSSProperties}>
      <BankBlock bank={player.bank} fresh={fresh} />
      {player.properties.filter((s) => s.cards.length > 0).map((s, i) => <SetBlock key={`${s.color}${i}`} set={s} fresh={fresh} />)}
    </div>
  );
}

function Facts({ player, settings }: { player: ClientPlayer; settings: GameSettings }) {
  const { t } = useCardText();
  return (
    <>
      <span>{fmt(t.table.setsProgress, { n: completeSetCount(player, settings.allowDuplicateSets), max: settings.setsToWin })}</span>
      <span>{fmt(t.table.inHand, { n: player.hand?.length ?? player.handCount })}</span>
      {oneAway(player, settings) && <span className="tag tag-warn"><TriangleAlert size={14} aria-hidden="true" />{t.table.oneSetAway}</span>}
      {!player.connected && <span className="tag">{t.table.away}</span>}
    </>
  );
}

/** Every set in one short row each, for when full blocks don't fit. */
function Chips({ player, fresh }: { player: ClientPlayer; fresh: Set<string> }) {
  return (
    <span className="blocks tight" style={{ "--block": "82px", padding: "0 8px 8px" } as React.CSSProperties}>
      <BankChip bank={player.bank} />
      {player.properties.filter((s) => s.cards.length > 0).map((s, i) => <SetChip key={i} set={s} fresh={fresh} />)}
    </span>
  );
}

const BLOCK = 100;

/** Would full-size blocks for everyone fit here without scrolling? */
function fitsFull(players: ClientPlayer[], width: number, height: number): boolean {
  const cols = Math.min(players.length, Math.max(1, Math.floor((width - 8) / 308)));
  const boardWidth = (width - 8) / cols - 24;
  const perRow = Math.max(1, Math.floor((boardWidth + 6) / (BLOCK + 6)));
  let total = 8;
  for (let i = 0; i < players.length; i += cols) {
    const tall = players.slice(i, i + cols).map((p) => {
      const heights = [58, ...p.properties.filter((s) => s.cards.length > 0).map((s) => 56 + s.cards.length * 33 + 22)];
      let h = 48;
      for (let r = 0; r < heights.length; r += perRow) h += Math.max(...heights.slice(r, r + perRow)) + 6;
      return h;
    });
    total += Math.max(...tall) + 8;
  }
  return total <= height;
}

export function Opponents({ state, players, mode, fresh }: {
  state: ClientGameState;
  players: ClientPlayer[];
  mode: LayoutMode;
  fresh: Set<string>;
}) {
  const { t } = useCardText();
  const turnId = state.turn?.playerId;
  const [picked, setPicked] = useState<string | null>(null);
  const [opened, setOpened] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 900, h: 400 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const active = players.find((p) => p.id === (picked ?? turnId)) ?? players[0];

  if (players.length === 0) return <p style={{ padding: 16 }}>{t.ui.noOpponents}</p>;

  const many = players.length > 1;
  const shown = players.find((p) => p.id === opened);
  const detail = shown && (
    <Sheet wide title={shown.name} onClose={() => setOpened(null)}>
      <div className="board-head" style={{ paddingInline: 0 }}><Facts player={shown} settings={state.settings} /></div>
      <Lots player={shown} fresh={fresh} block={120} />
    </Sheet>
  );
  if (mode === "phone" || (mode === "split" && players.length > 1)) {
    const short = box.h < (many ? 236 : 184);
    const onKey = (e: KeyboardEvent, i: number) => {
      const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (!step) return;
      const next = players[(i + step + players.length) % players.length];
      setPicked(next.id);
      (e.currentTarget.parentElement?.children[players.indexOf(next)] as HTMLElement | undefined)?.focus();
    };
    return (
      <div ref={ref} style={{ display: "flex", flexDirection: "column", height: "100%" }}>
        {many && <div className="tabs" role="tablist" data-count={players.length}>
          {players.map((p, i) => (
            <button
              key={p.id} type="button" role="tab" className="tab" id={`tab-${p.id}`} aria-controls="opponent-board"
              aria-selected={p.id === active.id} tabIndex={p.id === active.id ? 0 : -1} data-turn={p.id === turnId || undefined}
              onClick={() => setPicked(p.id)} onKeyDown={(e) => onKey(e, i)}
            >
              <FitText font="--font-sign" width={(box.w - 16) / players.length - 18} height={34} max={20} min={11} maxLines={2}>{p.name}</FitText>
              <span dir="ltr">{completeSetCount(p, state.settings.allowDuplicateSets)}/{state.settings.setsToWin} · {bankTotal(p)}M</span>
              {oneAway(p, state.settings) && <span className="tab-flag" role="img" aria-label={t.table.oneSetAway}><TriangleAlert size={12} /></span>}
            </button>
          ))}
        </div>}
        <ScrollArea className="tab-panel" style={{ flex: 1 }}>
          <div id="opponent-board" role={many ? "tabpanel" : undefined} aria-labelledby={many ? `tab-${active.id}` : undefined} style={{ padding: "2px 8px 8px" }}>
            {short ? (
              <button type="button" className="board-open" onClick={() => setOpened(active.id)}>
                <span className="board-head" style={{ padding: "2px 2px 4px" }}>{!many && <strong>{active.name}</strong>}<Facts player={active} settings={state.settings} /></span>
                <Chips player={active} fresh={fresh} />
              </button>
            ) : (
              <>
                <div className="board-head" style={{ padding: "4px 2px 6px" }}>{!many && <strong>{active.name}</strong>}<Facts player={active} settings={state.settings} /></div>
                <Lots player={active} fresh={fresh} block={mode === "phone" ? 100 : 92} />
              </>
            )}
          </div>
        </ScrollArea>
        {detail}
      </div>
    );
  }

  const tight = !fitsFull(players, box.w, box.h);
  return (
    <div ref={ref} style={{ height: "100%" }}>
      <ScrollArea style={{ height: "100%" }}>
        <div className="boards" data-tight={tight || undefined} style={{ "--cols": Math.min(players.length, Math.max(1, Math.floor(box.w / 300))) } as React.CSSProperties}>
          {players.map((p) => {
            const head = <div className="board-head"><strong>{p.name}</strong><Facts player={p} settings={state.settings} /></div>;
            return (
              <section key={p.id} className="board" data-turn={p.id === turnId || undefined} aria-label={p.name}>
                {tight ? (
                  <button type="button" className="board-open" onClick={() => setOpened(p.id)}>
                    {head}
                    <Chips player={p} fresh={fresh} />
                  </button>
                ) : (
                  <>{head}<div style={{ padding: "0 8px 8px" }}><Lots player={p} fresh={fresh} block={BLOCK} /></div></>
                )}
              </section>
            );
          })}
        </div>
      </ScrollArea>
      {detail}
    </div>
  );
}
