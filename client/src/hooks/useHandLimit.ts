import { useEffect, useState } from "react";
import type { ClientGameState } from "../types/game";

/**
 * Being over the hand limit only matters once the turn is about to end. Until
 * then the player may go into discard mode by ending the turn, and back out of
 * it to play more cards or move wildcards.
 */
export function useHandLimit(gameState: ClientGameState, playerId: string) {
  const [choosing, setChoosing] = useState(false);

  const { settings, turn } = gameState;
  const handSize =
    gameState.players.find((p) => p.id === playerId)?.hand?.length ?? 0;
  const isMyTurn = turn?.playerId === playerId;
  const excess =
    isMyTurn && settings.maxHandSize !== 999
      ? Math.max(0, handSize - settings.maxHandSize)
      : 0;

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (excess === 0) setChoosing(false);
  }, [excess]);

  return {
    /** Cards over the limit; 0 when it isn't this player's turn. */
    excess,
    /** Taps on the hand discard rather than play. */
    isDiscarding: excess > 0 && choosing,
    startDiscard: () => setChoosing(true),
    cancelDiscard: () => setChoosing(false),
  };
}
