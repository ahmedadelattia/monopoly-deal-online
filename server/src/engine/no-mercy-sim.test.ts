import { afterEach, describe, expect, spyOn, test } from "bun:test";
import { GameEngine } from "./game-engine.ts";
import { BotPlayer } from "./bot.ts";
import { countCards } from "./test-helpers.ts";
import {
  CardType,
  GamePhase,
  type GameState,
  PropertyColor,
  SET_SIZE,
  getOpenResponses,
  isRainbowWildcard,
  isSetComplete,
} from "../models/types.ts";

/**
 * Whole games between bots, each from its own seed, checked after every step.
 */

const realRandom = Math.random;
// The engine and the bots swallow their own mistakes to keep a table going.
const complaints = spyOn(console, "error");
afterEach(() => {
  Math.random = realRandom;
});

function seed(n: number): void {
  let a = n;
  Math.random = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function check(state: GameState): void {
  const cards = state.players.flatMap((p) => [
    ...p.hand,
    ...p.bank,
    ...p.properties.flatMap((s) => [...s.cards, ...(s.shack ? [s.shack] : [])]),
  ]);
  cards.push(...state.deck, ...state.discardPile);
  if (state.turn?.receivedCard) cards.push(state.turn.receivedCard.card);
  expect(cards.length).toBe(115);
  expect(new Set(cards.map((c) => c.id)).size).toBe(115);

  expect(state.turn?.cardsPlayed ?? 0).toBeLessThanOrEqual(3);
  for (const p of state.players) {
    expect(p.debtChips).toHaveLength(3);
    expect(p.debtChips).not.toContain(p.id);
    expect(p.bank.every((c) => !c.type.startsWith("property"))).toBe(true);
    const shacks = new Map<PropertyColor, number>();
    for (const s of p.properties) {
      expect(s.cards.length).toBeGreaterThan(0);
      expect(s.house ?? s.hotel).toBeNull();
      if (s.color === PropertyColor.Unassigned) {
        expect(s.shack ?? null).toBeNull();
        continue;
      }
      expect(s.cards.length).toBeLessThanOrEqual(SET_SIZE[s.color]);
      expect(s.cards.every(isRainbowWildcard)).toBe(false);
      expect(s.cards.every((c) => c.colors!.includes(s.color))).toBe(true);
      if (s.shack) shacks.set(s.color, (shacks.get(s.color) ?? 0) + 1);
    }
    expect([...shacks.values()].every((n) => n === 1)).toBe(true);
  }
  if (state.phase === GamePhase.Playing) {
    // Nobody can be sitting on a won game.
    for (const p of state.players) {
      const colors = p.properties.filter(isSetComplete).map((s) => s.color);
      expect(new Set(colors).size).toBeLessThan(3);
    }
  }
}

/** Now and then somebody drops out, comes back, resigns or leaves for good. */
function comeAndGo(engine: GameEngine, state: GameState): void {
  if (Math.random() > 0.08) return;
  const here = state.players.filter((p) => p.connected);
  const away = state.players.filter((p) => !p.connected && p.hand.length > 0);
  const luck = Math.random();
  if (away.length > 0 && luck < 0.5) away[0]!.connected = true;
  else if (here.length > 2) {
    const who = here[Math.floor(Math.random() * here.length)]!;
    if (luck < 0.8) who.connected = false;
    else if (luck < 0.9) engine.resignPlayer(state, who.id);
    else engine.removePlayer(state, who.id);
  }
}

function play(players: number, n: number, restless = false) {
  seed(n);
  const engine = new GameEngine();
  const bots = new BotPlayer(engine);
  const execute = (bots as any).executeAction;
  (bots as any).executeAction = (...args: unknown[]) => {
    try {
      execute.apply(bots, args);
    } catch (e) {
      console.error(e);
      throw e;
    }
  };
  const state = engine.createGame("000000");
  engine.updateSettings(state, {
    mode: "noMercy",
    turnTimer: 0,
    botSpeed: "instant",
  });
  for (let i = 0; i < players; i++) {
    engine.addPlayer(state, `Bot ${i}`, { isBot: true });
  }
  engine.startGame(state);

  const used = new Set<string>();
  const seen = { used, nested: 0, repaid: 0, otherTurnWin: false };
  let turns = 0;
  let last = 0;
  for (let step = 0; step < 20_000; step++) {
    for (const e of state.events!.filter((e) => e.id > last)) {
      last = e.id;
      if (e.kind === "turnStarted") turns++;
      if (e.kind === "debtRepaid") seen.repaid++;
      if (e.kind === "played") used.add(e.cards![0]!.type);
    }
    check(state);
    if (restless && state.phase === GamePhase.Playing) {
      comeAndGo(engine, state);
      check(state);
    }
    if (state.phase === GamePhase.Finished) {
      seen.otherTurnWin = state.winner !== state.turn?.playerId;
      return { state, turns, ...seen };
    }
    const turn = state.turn!;
    const before = JSON.stringify([state.players, turn, state.discardPile]);
    const wild = turn.pendingWildcardAssignments?.[0];
    const action = turn.pendingAction;
    if (wild) {
      engine.assignReceivedWildcard(
        state,
        wild.playerId,
        wild.cardId,
        wild.availableColors[0]!,
      );
    } else if (turn.receivedCard) {
      bots.useReceivedCard(state, turn.receivedCard.playerId);
    } else if (action) {
      if (action.sourcePlayerId !== turn.playerId) seen.nested++;
      bots.respondToAction(state, getOpenResponses(action)[0]!.responderId);
    } else {
      bots.playTurn(state, turn.playerId);
    }
    if (JSON.stringify([state.players, state.turn, state.discardPile]) === before) {
      throw new Error(`Stuck: ${players} players, seed ${n}, ${before}`);
    }
  }
  throw new Error(`Never ended: ${players} players, seed ${n}`);
}

const GAMES = Number(process.env.NO_MERCY_GAMES ?? 60);

describe("No Mercy: whole games between bots", () => {
  const used = new Set<string>();
  const totals = { nested: 0, repaid: 0, otherTurnWin: 0 };

  for (const players of [2, 3, 4, 5]) {
    test(`${GAMES} games with ${players} players all end`, () => {
      const lengths: number[] = [];
      for (let n = 1; n <= GAMES; n++) {
        const result = play(players, players * 100_000 + n);
        lengths.push(result.turns);
        expect(result.state.winner).toBeTruthy();
        result.used.forEach((t) => used.add(t));
        totals.nested += result.nested;
        totals.repaid += result.repaid;
        totals.otherTurnWin += Number(result.otherTurnWin);
      }
      lengths.sort((a, b) => a - b);
      expect(complaints).not.toHaveBeenCalled();
      const average = lengths.reduce((a, b) => a + b, 0) / lengths.length;
      console.log(
        `No Mercy, ${players} players: ${average.toFixed(1)} turns on average, ` +
          `middle ${lengths[lengths.length >> 1]}, longest ${lengths.at(-1)}`,
      );
    }, 120_000);
  }

  test("games in which people come and go all end too", () => {
    for (let n = 1; n <= GAMES * 2; n++) {
      expect(play(3 + (n % 3), 900_000 + n, true).state.winner).toBeTruthy();
    }
    expect(complaints).not.toHaveBeenCalled();
  }, 120_000);

  test("the games between them used every card and every kind of step", () => {
    const effects = Object.values(CardType).filter((t) =>
      [
        "rentDual", "rentWild", "doubleRentDual", "doubleRentWild", "dealBreaker",
        "forcedDebt", "goAgain", "heist", "marketCrash", "passGoGoGo",
        "repossession", "shack", "superSlyDeal", "taxCollector", "toughLuck",
        "unfairTrade", "yoink",
      ].includes(t),
    );
    expect(effects.filter((t) => !used.has(t))).toEqual([]);
    expect(totals.repaid).toBeGreaterThan(0);
    expect(totals.nested).toBeGreaterThan(0);
    expect(totals.otherTurnWin).toBeGreaterThan(0);
    console.log("No Mercy totals", totals);
  });
});
