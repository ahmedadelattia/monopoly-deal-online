export const BOT_NAMES = [
  "Biscuit", "Pepper", "Noodle", "Mango", "Pickle", "Waffle", "Olive", "Sprout",
  "Cocoa", "Peanut", "Kiwi", "Maple", "Pudding", "Ginger", "Nacho", "Clover",
  "Mochi", "Pretzel", "Juniper", "Toffee", "Basil", "Fig", "Dumpling", "Hazel",
];

/** A random bot name not already used in this game. */
export function getRandomBotName(usedNames: string[]): string {
  const available = BOT_NAMES.filter((name) => !usedNames.includes(name));
  if (available.length === 0) {
    const botCount = usedNames.filter((name) => name.startsWith("Bot ")).length;
    return `Bot ${botCount + 1}`;
  }
  return available[Math.floor(Math.random() * available.length)]!;
}
