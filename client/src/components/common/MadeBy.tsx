import { Heart } from "lucide-react";
import { useI18n } from "../../i18n";

export function MadeBy() {
  const t = useI18n((s) => s.t);
  const [before, after] = t.lobby.madeWithLoveBy.split("♥");
  return (
    <span className="made-by">
      {before}<Heart size={16} fill="#ff4b4b" stroke="#fff" strokeWidth={1.5} style={{ display: "inline", verticalAlign: "-3px" }} aria-hidden="true" />{after}{" "}
      <bdi>Ahmed Attia</bdi>
    </span>
  );
}
