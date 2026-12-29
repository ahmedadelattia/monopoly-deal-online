import type { Locale } from "../index";
import type { ModeText } from "./types";
import { en } from "./en";
import { es } from "./es";
import { hi } from "./hi";
import { bn } from "./bn";
import { mr } from "./mr";
import { ta } from "./ta";
import { te } from "./te";
import { fr } from "./fr";
import { ptBR } from "./pt-BR";
import { de } from "./de";
import { ur } from "./ur";
import { ar } from "./ar";
import { fil } from "./fil";
import { vi } from "./vi";
import { id } from "./id";

export const modes: Record<Locale, ModeText> = {
  en, es, hi, bn, mr, ta, te, fr, "pt-BR": ptBR, de, ur, ar, fil, vi, id,
};
