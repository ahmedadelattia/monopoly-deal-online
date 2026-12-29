import { useEffect, useState } from "react";
import { TurnPhase, type ClientGameState } from "../types/game";

/**
 * Being over the hand limit only matters once the turn is about to end. Until
 * then the player may go into discard mode by ending the turn, and back out of
 * it to play more cards. Without plays left, discarding is all there is to do.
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
  const playsLeft = settings.movesPerTurn - (turn?.cardsPlayed ?? 0);
  const mustDiscard =
    excess > 0 && playsLeft <= 0 && turn?.phase === TurnPhase.Play;

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (excess === 0) setChoosing(false);
  }, [excess]);

  return {
    /** Cards over the limit; 0 when it isn't this player's turn. */
    excess,
    /** Taps on the hand discard rather than play. */
    isDiscarding: excess > 0 && (choosing || mustDiscard),
    /** No plays left: discarding cannot be put off. */
    mustDiscard,
    startDiscard: () => setChoosing(true),
    cancelDiscard: () => setChoosing(false),
  };
}
