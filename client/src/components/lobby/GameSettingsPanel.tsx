import { useState } from "react";
import { Check, Plus, Trash2 } from "lucide-react";
import {
  BUILT_IN_RULE_SETS, getCustomRuleSets, saveCustomRuleSets, settingsMatchRuleSet,
  type GameSettings, type SettingsRuleSet,
} from "../../types/game";
import { useI18n } from "../../i18n";
import { ToggleRow } from "../ui/Toggle";

function Slider({ label, hint, value, shown = String(value), min, max, step = 1, disabled, onChange }: {
  label: string; hint?: string; value: number; shown?: string; min: number; max: number; step?: number; disabled: boolean; onChange: (n: number) => void;
}) {
  return (
    <label className="slider">
      <strong>{label}</strong>
      <output className="sign">{shown}</output>
      {hint && <p>{hint}</p>}
      <input type="range" min={min} max={max} step={step} value={value} disabled={disabled} aria-valuetext={shown} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}

export function GameSettingsPanel({ isHost, settings, onSettingsChange, isPublic = false, onPublicChange }: {
  isHost: boolean;
  settings: GameSettings;
  onSettingsChange: (settings: GameSettings) => void;
  /** Visibility belongs to the room, so it never affects rule-set matching. */
  isPublic?: boolean;
  onPublicChange?: (isPublic: boolean) => void;
}) {
  const t = useI18n((s) => s.t);
  const g = t.gameSettings;
  const [custom, setCustom] = useState<SettingsRuleSet[]>(getCustomRuleSets);
  const [naming, setNaming] = useState<string | null>(null);
  const all = [...BUILT_IN_RULE_SETS, ...custom];
  const active = all.find((p) => settingsMatchRuleSet(settings, p));
  const set = <K extends keyof GameSettings>(key: K, value: GameSettings[K]) => onSettingsChange({ ...settings, [key]: value });
  const store = (list: SettingsRuleSet[]) => {
    setCustom(list);
    saveCustomRuleSets(list);
  };
  const save = () => {
    const name = naming?.trim();
    if (!name) return;
    store([...custom, { id: `custom-${Date.now()}`, name, settings: { ...settings } }]);
    setNaming(null);
  };
  const off = !isHost;

  return (
    <section className="panel wait-settings">
      <h2>{g.title}{off && <span className="muted"> {g.hostOnly}</span>}</h2>
      {onPublicChange && <ToggleRow label={g.publicGame} hint={g.publicGameHint} checked={isPublic} onChange={onPublicChange} disabled={off} />}

      <div className="setting-block">
        <span className="field-label">{g.ruleSet}</span>
        <div className="segments">
          {all.map((r) => (
            <button key={r.id} type="button" className="segment" aria-pressed={active?.id === r.id} disabled={off} onClick={() => onSettingsChange({ ...r.settings })}>{r.name}</button>
          ))}
          {!active && naming === null && <button type="button" className="segment" aria-pressed="true" disabled={off} onClick={() => setNaming("")} title={g.saveAsRuleSet}><Plus size={17} aria-hidden="true" />{g.custom}</button>}
          {active && !active.builtIn && isHost && (
            <button type="button" className="icon-btn" aria-label={`${g.deleteRuleSet}: ${active.name}`} title={g.deleteRuleSet} onClick={() => store(custom.filter((c) => c.id !== active.id))}><Trash2 size={19} /></button>
          )}
        </div>
        {naming !== null && (
          <form style={{ display: "flex", gap: 8, marginTop: 8 }} onSubmit={(e) => { e.preventDefault(); save(); }}>
            <input className="field" autoFocus value={naming} placeholder={g.ruleSetName} aria-label={g.ruleSetName} onChange={(e) => setNaming(e.target.value)} />
            <button type="submit" className="btn btn-primary" disabled={!naming.trim()} aria-label={t.settings.save}><Check size={20} /></button>
          </form>
        )}
      </div>

      <Slider label={g.maxHandSize} value={settings.maxHandSize === 999 ? 15 : settings.maxHandSize} shown={settings.maxHandSize === 999 ? t.settings.unlimited : undefined} min={7} max={15} disabled={off} onChange={(n) => set("maxHandSize", n === 15 ? 999 : n)} />
      <ToggleRow label={g.turnTimer} checked={settings.turnTimer > 0} onChange={(on) => set("turnTimer", on ? 60 : 0)} disabled={off} />
      {settings.turnTimer > 0 && <Slider label="" value={settings.turnTimer} shown={`${settings.turnTimer}s`} min={10} max={120} step={10} disabled={off} onChange={(n) => set("turnTimer", n)} />}
      <Slider label={g.movesPerTurn} hint={g.movesPerTurnHint} value={settings.movesPerTurn} min={1} max={5} disabled={off} onChange={(n) => set("movesPerTurn", n)} />
      <Slider label={g.setsToWin} hint={g.setsToWinHint} value={settings.setsToWin} min={1} max={5} disabled={off} onChange={(n) => set("setsToWin", n)} />
      <Slider label={g.drawCardsPerTurn} hint={g.drawCardsPerTurnHint} value={settings.drawCardsPerTurn} min={1} max={5} disabled={off} onChange={(n) => set("drawCardsPerTurn", n)} />
      <ToggleRow label={g.allowDuplicateSets} hint={g.allowDuplicateSetsHint} checked={settings.allowDuplicateSets} onChange={(v) => set("allowDuplicateSets", v)} disabled={off} />
      <ToggleRow label={g.wildcardFlipCountsAsMove} hint={g.wildcardFlipHint} checked={settings.wildcardFlipCountsAsMove} onChange={(v) => set("wildcardFlipCountsAsMove", v)} disabled={off} />
      <ToggleRow label={g.requireHouseBeforeHotel} hint={g.requireHouseBeforeHotelHint} checked={settings.requireHouseBeforeHotel} onChange={(v) => set("requireHouseBeforeHotel", v)} disabled={off} />
      <div className="setting-block">
        <span className="field-label">{g.botSpeed}</span>
        <div className="segments">
          {(["slow", "normal", "fast", "instant"] as const).map((s) => (
            <button key={s} type="button" className="segment" style={{ textTransform: "capitalize" }} aria-pressed={settings.botSpeed === s} disabled={off} onClick={() => set("botSpeed", s)}>{g[s]}</button>
          ))}
        </div>
      </div>
    </section>
  );
}
