/**
 * Table themes. The colours themselves are CSS variables on `.felt-{id}` in
 * index.css; `felt` and `accent` here only draw the swatches in Settings.
 * The ids are persisted in players' browsers, so keep them stable.
 */
export interface FeltTheme {
  id: string;
  name: string;
  feltClass: `felt-${string}`;
  /** Your side of the table. */
  felt: string;
  /** Everyone else's side. */
  ground: string;
  /** Action colour. */
  accent: string;
}

export const themes = {
  emerald: { id: "emerald", name: "Emerald", feltClass: "felt-emerald", felt: "#14634a", ground: "#dde8de", accent: "#d4f04a" },
  teal: { id: "teal", name: "Teal", feltClass: "felt-teal", felt: "#0b5a6b", ground: "#d8e8eb", accent: "#c6f56a" },
  soviet: { id: "soviet", name: "Soviet", feltClass: "felt-soviet", felt: "#9b1b20", ground: "#f1ddd2", accent: "#ffd84a" },
  midnight: { id: "midnight", name: "Midnight", feltClass: "felt-midnight", felt: "#1b2c60", ground: "#333d57", accent: "#ffd84a" },
  forest: { id: "forest", name: "Forest", feltClass: "felt-forest", felt: "#2c5a2a", ground: "#e2e9d3", accent: "#ffe27a" },
  amber: { id: "amber", name: "Amber", feltClass: "felt-amber", felt: "#7c4210", ground: "#f2e4cd", accent: "#ffe27a" },
  slate: { id: "slate", name: "Slate", feltClass: "felt-slate", felt: "#33414f", ground: "#dee4e9", accent: "#a6e3ff" },
  plum: { id: "plum", name: "Plum", feltClass: "felt-plum", felt: "#5a2269", ground: "#eadcee", accent: "#ffc7ec" },
  indigo: { id: "indigo", name: "Indigo", feltClass: "felt-indigo", felt: "#3230a6", ground: "#dfdff5", accent: "#ffe27a" },
  graphite: { id: "graphite", name: "Graphite", feltClass: "felt-graphite", felt: "#1f2123", ground: "#3a3d40", accent: "#d4f04a" },
} as const satisfies Record<string, FeltTheme>;

export type ThemeName = keyof typeof themes;

export const THEME_IDS = Object.keys(themes) as readonly ThemeName[];

export const DEFAULT_THEME: ThemeName = "emerald";

export function getTheme(themeName: ThemeName = DEFAULT_THEME): FeltTheme {
  return themes[themeName] ?? themes[DEFAULT_THEME];
}
