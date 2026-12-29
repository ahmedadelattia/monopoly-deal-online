import { Heart } from "lucide-react";
import { useI18n } from "../../i18n";

export function MadeBy() {
  const t = useI18n((s) => s.t);
  const [before, after] = t.lobby.madeWithLoveBy.split("♥");
  return (
    <span className="made-by">
      {before}<Heart size={14} fill="currentColor" style={{ display: "inline", verticalAlign: "-2px" }} aria-hidden="true" />{after}{" "}
      <a className="link" href="https://alex.wohlbruck.com" target="_blank" rel="noopener noreferrer">Alex Wohlbruck</a>
    </span>
  );
}
