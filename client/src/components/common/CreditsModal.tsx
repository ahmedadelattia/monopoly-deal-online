import { useI18n } from "../../i18n";
import { MadeBy } from "./MadeBy";
import { Sheet } from "./Sheet";

export function CreditsModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const t = useI18n((s) => s.t);
  if (!isOpen) return null;
  const c = t.credits;
  return (
    <Sheet title={c.title} onClose={onClose}>
      <div className="prose">
        <p><MadeBy /></p>
        <p>{c.forkOf}</p>
        <h3>{c.music}</h3>
        <p><a className="link" href="https://pixabay.com/users/casino-vip-music-54275592/" target="_blank" rel="noopener noreferrer">{c.musicBody}</a></p>
      </div>
    </Sheet>
  );
}
