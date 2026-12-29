// One colour and one house per seat. A player's house, ground and van always
// share it, and it never changes with who is looking.
export interface Look {
  /** Roof, van and ground. White text on it passes 4.5:1. */
  color: string;
  wall: string;
  roof: "gable" | "flat" | "saw" | "hip" | "step" | "barn";
}

const LOOKS: Look[] = [
  { color: "#cf3a25", wall: "#ffffff", roof: "gable" },
  { color: "#1746a8", wall: "#ffe08a", roof: "flat" },
  { color: "#7a3fa0", wall: "#ffd2c4", roof: "saw" },
  { color: "#85500f", wall: "#d9ecc6", roof: "barn" },
  { color: "#b82a72", wall: "#fff3c9", roof: "step" },
  { color: "#0d6c7d", wall: "#f7dcea", roof: "hip" },
];

export function lookOf(players: { id: string }[], id: string): Look {
  const seat = players.findIndex((p) => p.id === id);
  return LOOKS[(seat < 0 ? 0 : seat) % LOOKS.length];
}
