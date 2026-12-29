import { useState, type FormEvent } from "react";
import { ArrowLeft } from "lucide-react";
import { useGameStore } from "../../hooks/useGameStore";
import { useI18n } from "../../i18n";
import { Town } from "../town/Town";
import { PageBar } from "../common/PageBar";

interface NameEntryDialogProps {
  roomCode: string;
  onSubmit: (name: string) => void;
  onBack: () => void;
}

/** What an invite link opens: which room this is, and what to call you. */
export function NameEntryDialog({ roomCode, onSubmit, onBack }: NameEntryDialogProps) {
  const t = useI18n((s) => s.t);
  // Returning players only have to confirm the name they used last time.
  const [name, setName] = useState(useGameStore((s) => s.playerName) ?? "");
  const trimmed = name.trim();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (trimmed) onSubmit(trimmed);
  };
  return (
    <div className="page min-h-dynamic-screen">
      <PageBar start={
        <button type="button" className="icon-btn" onClick={onBack}>
          <ArrowLeft size={21} className="flip-rtl" aria-hidden="true" />{t.common.back}
        </button>
      } />
      <main className="join-main">
        <h1>{t.lobby.joiningRoom} <span className="sign join-code" dir="ltr">{roomCode}</span></h1>
        <form className="panel lobby-panel" onSubmit={submit}>
          <label>
            <span className="field-label">{t.lobby.yourName}</span>
            <input className="field" type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder={t.lobby.enterName} maxLength={20} autoComplete="nickname" autoFocus />
          </label>
          <button type="submit" className="btn btn-lg btn-block btn-primary" disabled={!trimmed}>{t.lobby.joinGame}</button>
        </form>
      </main>
      <Town van={trimmed} />
      <div className="grass" style={{ height: 40 }} />
    </div>
  );
}
