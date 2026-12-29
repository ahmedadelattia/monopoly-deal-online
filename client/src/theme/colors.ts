/**
 * Table themes: the same street at other hours and in other weather. The
 * colours are CSS variables on `.felt-{id}` in index.css. The ids are
 * persisted in players' browsers, so keep them stable.
 */
export interface FeltTheme {
  id: string;
  name: string;
  feltClass: `felt-${string}`;
  /** Everyone else's side, and every page outside the game. */
  sky: string;
  /** Your own ground. */
  lot: string;
}

export const themes = {
  emerald: { id: "emerald", name: "Morning", feltClass: "felt-emerald", sky: "#8fd0e6", lot: "#287f50" },
  teal: { id: "teal", name: "Seaside", feltClass: "felt-teal", sky: "#9fdccf", lot: "#2a7d5c" },
  soviet: { id: "soviet", name: "Red dawn", feltClass: "felt-soviet", sky: "#f4b39d", lot: "#3f7a35" },
  midnight: { id: "midnight", name: "Night", feltClass: "felt-midnight", sky: "#2f4380", lot: "#1f6443" },
  forest: { id: "forest", name: "Meadow", feltClass: "felt-forest", sky: "#c3dfae", lot: "#1f6443" },
  amber: { id: "amber", name: "Late afternoon", feltClass: "felt-amber", sky: "#f7c77a", lot: "#5c7424" },
  slate: { id: "slate", name: "Rain", feltClass: "felt-slate", sky: "#b8c6d1", lot: "#3b7259" },
  plum: { id: "plum", name: "Dusk", feltClass: "felt-plum", sky: "#d3b5e3", lot: "#2f7a58" },
  indigo: { id: "indigo", name: "Early evening", feltClass: "felt-indigo", sky: "#a9b2f2", lot: "#247a56" },
  graphite: { id: "graphite", name: "Cloudy night", feltClass: "felt-graphite", sky: "#414b5a", lot: "#2f6349" },
} as const satisfies Record<string, FeltTheme>;

export type ThemeName = keyof typeof themes;

export const THEME_IDS = Object.keys(themes) as readonly ThemeName[];

export const DEFAULT_THEME: ThemeName = "emerald";

export function getTheme(themeName: ThemeName = DEFAULT_THEME): FeltTheme {
  return themes[themeName] ?? themes[DEFAULT_THEME];
}
