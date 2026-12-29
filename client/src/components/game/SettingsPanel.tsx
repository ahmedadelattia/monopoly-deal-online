import { Check, Coffee, Github, SkipForward } from "lucide-react";
import { useI18n, LOCALES, type Locale } from "../../i18n";
import { useGameStore, isMonopolyDealDomain } from "../../hooks/useGameStore";
import { THEME_IDS, themes } from "../../theme/colors";
import {
  SOUND_THEMES, SOUND_THEME_HINT, SOUND_THEME_LABEL, previewSound, useSoundSettings, type SoundTheme,
} from "../../hooks/useSoundManager";
import { previewHaptic } from "../../hooks/useHaptics";
import { useModalParam } from "../../hooks/useModalParam";
import { Sheet } from "../common/Sheet";
import type { MusicProps } from "../common/PageBar";
import { MadeBy } from "../common/MadeBy";
import { ToggleRow } from "../ui/Toggle";

export function SettingsPanel({ isOpen, onClose, sfxEnabled, onToggleSfx, musicControls }: {
  isOpen: boolean;
  onClose: () => void;
  sfxEnabled: boolean;
  onToggleSfx: () => void;
  musicControls?: MusicProps;
}) {
  const { t, locale, setLocale } = useI18n();
  const { theme, setTheme, useSocialistTheme, setUseSocialistTheme, tapToConfirm, setTapToConfirm } = useGameStore();
  const { soundTheme, setSoundTheme, hapticsEnabled, toggleHaptics } = useSoundSettings();
  const { open } = useModalParam();
  if (!isOpen) return null;

  return (
    <Sheet title={t.settings.title} onClose={onClose}>
      <fieldset className="plain">
        <legend className="field-label">{t.settings.theme}</legend>
        <div className="swatches">
          {THEME_IDS.map((id) => (
            <button
              key={id} type="button" className={`swatch ${themes[id].feltClass}`} aria-pressed={theme === id}
              aria-label={themes[id].name} title={themes[id].name} onClick={() => setTheme(id)}
            >
              <i /><i /><i />{theme === id && <Check size={20} aria-hidden="true" />}
            </button>
          ))}
        </div>
      </fieldset>
      {!isMonopolyDealDomain && <ToggleRow label={t.socialist.title} hint={t.socialist.subtitle} checked={useSocialistTheme} onChange={setUseSocialistTheme} />}
      <label className="setting-block">
        <span className="field-label">{t.settings.language}</span>
        <select className="field" value={locale} onChange={(e) => setLocale(e.target.value as Locale)}>
          {LOCALES.map(({ code, label }) => <option key={code} value={code}>{label}</option>)}
        </select>
      </label>
      <ToggleRow label={t.settings.tapToConfirm} checked={tapToConfirm} onChange={setTapToConfirm} />
      <ToggleRow label={t.settings.soundEffects} checked={sfxEnabled} onChange={onToggleSfx} />
      {sfxEnabled && (
        <label className="setting-block">
          <span className="field-label">{t.settings.soundTheme}</span>
          <select className="field" value={soundTheme} onChange={(e) => {
            const id = e.target.value as SoundTheme;
            setSoundTheme(id);
            previewSound(id, "setComplete");
          }}>
            {SOUND_THEMES.map((id: SoundTheme) => <option key={id} value={id}>{SOUND_THEME_LABEL[id]}{SOUND_THEME_HINT[id] ? ` (${SOUND_THEME_HINT[id]})` : ""}</option>)}
          </select>
        </label>
      )}
      <ToggleRow label={t.settings.haptics} checked={hapticsEnabled} onChange={() => { toggleHaptics(); if (!hapticsEnabled) previewHaptic("complete"); }} />
      {musicControls && (
        <>
          <ToggleRow label={t.settings.backgroundMusic} checked={musicControls.isPlaying} onChange={musicControls.onToggle} />
          {musicControls.isPlaying && <button type="button" className="btn btn-secondary" onClick={musicControls.onNext}><SkipForward size={18} aria-hidden="true" />{t.ui.nextTrack}</button>}
        </>
      )}
      <div className="setting-links">
        <a className="btn btn-secondary" href="https://buymeacoffee.com/alexwohlbruck" target="_blank" rel="noopener noreferrer"><Coffee size={18} aria-hidden="true" />{t.lobby.buyMeACoffee}</a>
        <button type="button" className="btn btn-secondary" onClick={() => open("credits")}>{t.settings.credits}</button>
        <a className="btn btn-secondary" href="https://github.com/alexwohlbruck/coopoly-deal" target="_blank" rel="noopener noreferrer"><Github size={18} aria-hidden="true" />{t.common.sourceCode}</a>
      </div>
      <MadeBy />
    </Sheet>
  );
}
