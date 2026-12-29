import type { ReactNode } from "react";
import { useI18n } from "../../i18n";
import { Sheet } from "./Sheet";

const A = ({ href, children }: { href: string; children: ReactNode }) => (
  <a className="link" href={href} target="_blank" rel="noopener noreferrer">{children}</a>
);

const FRONTEND = [
  ["React", "https://react.dev"], ["React Router", "https://reactrouter.com"],
  ["Zustand", "https://zustand.docs.pmnd.rs"], ["Framer Motion", "https://www.framer.com/motion/"],
  ["Lucide", "https://lucide.dev"], ["mobile-drag-drop", "https://github.com/timruffles/mobile-drag-drop"],
  ["@web-kits/audio", "https://github.com/web-kits/audio"], ["web-haptics", "https://github.com/web-kits/web-haptics"],
  ["Tailwind CSS", "https://tailwindcss.com"], ["Vite", "https://vite.dev"],
  ["TypeScript", "https://www.typescriptlang.org"], ["Umami", "https://umami.is"], ["Barlow", "https://github.com/jpt/barlow"],
];
const BACKEND = [["Bun", "https://bun.sh"], ["Hono", "https://hono.dev"], ["TypeScript", "https://www.typescriptlang.org"]];

export function CreditsModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const t = useI18n((s) => s.t);
  if (!isOpen) return null;
  const c = t.credits;
  const list = (items: string[][]) => items.map(([name, href], i) => <span key={name}>{i > 0 && ", "}<A href={href}>{name}</A></span>);
  return (
    <Sheet title={c.title} onClose={onClose}>
      <div className="prose">
        <h3>{c.dedicatedTo}</h3>
        <p><strong>{c.dedicatedToName}</strong> {c.dedicatedToBody}</p>
        <h3>{c.originalGame}</h3>
        <p>{c.originalGameBody}</p>
        <h3>{c.music}</h3>
        <p><A href="https://pixabay.com/users/casino-vip-music-54275592/">{c.musicBody}</A></p>
        <h3>{c.openSource}</h3>
        <p>{c.frontend}: {list(FRONTEND)}</p>
        <p>{c.backend}: {list(BACKEND)}</p>
        <h3>{c.madeBy}</h3>
        <p><A href="https://alex.wohlbruck.com">Alex Wohlbruck</A>, <A href="https://github.com/alexwohlbruck/coopoly-deal">{t.common.sourceCode}</A></p>
      </div>
    </Sheet>
  );
}
