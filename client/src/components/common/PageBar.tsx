import type { ReactNode } from "react";
import { BookOpen, Github, Pause, Play, Settings, SkipForward } from "lucide-react";
import { useI18n } from "../../i18n";
import { useModalParam } from "../../hooks/useModalParam";
import { useSoundSettings } from "../../hooks/useSoundManager";
import { DEFAULT_SETTINGS, type GameSettings } from "../../types/game";
import { SettingsPanel } from "../game/SettingsPanel";
import { CreditsModal } from "./CreditsModal";
import { GameRulesModal } from "./GameRulesModal";

export interface MusicProps {
  isPlaying: boolean;
  onToggle: () => void;
  onNext: () => void;
}

/** Header for every screen outside the game, with the dialogs it opens. */
export function PageBar({ music, settings = DEFAULT_SETTINGS, start }: { music?: MusicProps; settings?: GameSettings; start?: ReactNode }) {
  const t = useI18n((s) => s.t);
  const { modal, open, close } = useModalParam();
  const { sfxEnabled, toggleSfx } = useSoundSettings();
  return (
    <>
      <header className="page-bar on-shell">
        {start}
        <span style={{ flex: 1 }} />
        <button type="button" className="icon-btn" onClick={() => open("rules")}><BookOpen size={21} aria-hidden="true" />{t.common.rules}</button>
        {music && (
          <>
            <button type="button" className="icon-btn" aria-pressed={music.isPlaying} onClick={music.onToggle} aria-label={music.isPlaying ? t.ui.pauseMusic : t.ui.playMusic} title={music.isPlaying ? t.ui.pauseMusic : t.ui.playMusic}>
              {music.isPlaying ? <Pause size={21} /> : <Play size={21} />}
            </button>
            {music.isPlaying && <button type="button" className="icon-btn" onClick={music.onNext} aria-label={t.ui.nextTrack} title={t.ui.nextTrack}><SkipForward size={21} /></button>}
          </>
        )}
        <a className="icon-btn hide-narrow" href="https://github.com/alexwohlbruck/coopoly-deal" target="_blank" rel="noopener noreferrer" aria-label={t.common.sourceCode} title={t.common.sourceCode}><Github size={21} /></a>
        <button type="button" className="icon-btn" onClick={() => open("settings")} aria-label={t.settings.title} title={t.settings.title}><Settings size={21} /></button>
      </header>
      <GameRulesModal isOpen={modal === "rules"} onClose={close} settings={settings} />
      <CreditsModal isOpen={modal === "credits"} onClose={close} />
      <SettingsPanel isOpen={modal === "settings"} onClose={close} sfxEnabled={sfxEnabled} onToggleSfx={toggleSfx} musicControls={music} />
    </>
  );
}
