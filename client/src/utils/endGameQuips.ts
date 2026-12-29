// End-of-game lines, by final rank (1-4). The standings and the share text
// use the same pool, so both show the same line for the same game.
//
// Tone: friendly and short. No line may claim a fact about the game, because
// the rules (sets to win, for example) can differ.

import type { ClientPlayer } from "../types/game";
import { isSetComplete } from "../types/game";

export const QUIPS: Record<number, readonly string[]> = {
  1: [
    "The deeds are signed. The keys are yours.",
    "Moved in, set up, cashed out.",
    "The whole street is looking at you.",
    "Rent day is every day now.",
    "Nicely dealt.",
    "Every card in its place.",
    "That is how you close a deal.",
    "The neighbors would like a word.",
    "Own the street, own the night.",
    "Shuffled, dealt, delivered.",
    "A set here, a set there, a win.",
    "Somebody get this player a bigger bank.",
  ],
  2: [
    "Came up a deed shy. Rematch?",
    "Silver medal, gilded edges.",
    "Held the line. The line moved.",
    "Second place: the most painful place.",
    "One good draw away.",
    "So close you could smell the fresh paint.",
    "The plan was sound. The cards were not.",
    "Next time, keep a Just Say No.",
    "Runner-up, with a very nice garden.",
    "Almost had the keys.",
  ],
  3: [
    "Built things. Lost things. Mostly built.",
    "Held the middle. The middle held back.",
    "Some collected, some handed over.",
    "Paid a lot of rent today.",
    "A solid street, a few gaps.",
    "The cards had other plans.",
    "Good neighbor, tough game.",
    "Saving the big move for next time.",
    "It was going so well.",
    "Not the win. Still a good story.",
  ],
  4: [
    "Honored to participate.",
    "Everyone's favorite tenant.",
    "Paid rent. Paid more rent.",
    "The bank says hello. It is empty.",
    "Great company, terrible cards.",
    "Room to grow. Lots of it.",
    "The deck owes you one.",
    "Generous to a fault.",
    "Next game starts at zero for everyone.",
    "Somebody had to fund the winner.",
  ],
};

/** Deterministic pick — hashes the seed and indexes into the array.
 *  Stable for a given seed so the same game always shows the same quip
 *  in standings + share + any future surface. */
export function pickQuip(arr: readonly string[], seed: string): string {
  let h = 0;
  for (let i = 0; i < seed.length; i++) {
    h = (h * 31 + seed.charCodeAt(i)) | 0;
  }
  const idx = Math.abs(h) % arr.length;
  return arr[idx] ?? arr[0]!;
}

/** Pick a quip for a player given their final rank. The seed combines
 *  player id + per-game token so the same player gets the same quip
 *  every game (deterministic per game) but different players in the
 *  same game see different lines. */
export function quipForRank(
  rank: number,
  isYou: boolean,
  playerId: string,
  gameSeed: string | number,
): string {
  const arr = QUIPS[rank] ?? QUIPS[4]!;
  const seed = `${playerId}:${gameSeed}`;
  // YOU at rank ≥ 3 always pulls from the rank-3 pool — the rank-4
  // pool's "honored to participate" framing is fine for someone else
  // but reads passive-aggressive when it's about you.
  if (isYou && rank >= 3) {
    return pickQuip(QUIPS[3]!, seed);
  }
  return pickQuip(arr, seed);
}

/** Sort players by final rank order:
 *  1. The winner (declared by the game) is always first.
 *  2. Then by complete sets descending.
 *  3. Then by total value (bank + properties) descending. */
export function sortPlayersByRank(
  players: ClientPlayer[],
  winnerId: string | null,
): ClientPlayer[] {
  return [...players].sort((a, b) => {
    if (a.id === winnerId) return -1;
    if (b.id === winnerId) return 1;
    const aSets = a.properties.filter(isSetComplete).length;
    const bSets = b.properties.filter(isSetComplete).length;
    if (aSets !== bSets) return bSets - aSets;
    const aValue =
      a.bank.reduce((sum, c) => sum + c.value, 0) +
      a.properties.flatMap((s) => s.cards).reduce((sum, c) => sum + c.value, 0);
    const bValue =
      b.bank.reduce((sum, c) => sum + c.value, 0) +
      b.properties.flatMap((s) => s.cards).reduce((sum, c) => sum + c.value, 0);
    return bValue - aValue;
  });
}

/** What rank did this player finish at? 1-indexed, capped at 4 (since
 *  our quip pool only has 4 buckets — 5th and 6th place use the same
 *  rank-4 framing). */
export function getPlayerRank(
  players: ClientPlayer[],
  playerId: string,
  winnerId: string | null,
): number {
  const sorted = sortPlayersByRank(players, winnerId);
  const idx = sorted.findIndex((p) => p.id === playerId);
  return idx === -1 ? 4 : Math.min(idx + 1, 4);
}
