import type { ClientGameState, ClientPlayer } from "../../types/game";
import { useCardText } from "../../utils/card-text";
import { comma, fmt } from "../../i18n/format";
import { ChipArt } from "../cards/art";
import { Sheet } from "../common/Sheet";
import { HouseMark } from "../town/House";
import { lookOf } from "../town/looks";

const nameIn = (state: ClientGameState, id: string) => state.players.find((p) => p.id === id)?.name ?? "";

/** A player's debt chips: white while unused, in the holder's colour and with
 *  their initial once someone has it. */
export function Chips({ state, player, size = 18, onOpen }: { state: ClientGameState; player: ClientPlayer; size?: number; onOpen?: () => void }) {
  const m = useCardText().t.modes;
  if (!player.debtChips) return null;
  const spoken = `${m.chips}: ${player.debtChips.map((id) => (id ? fmt(m.chipWith, { name: nameIn(state, id) }) : m.chipOwn)).join(comma())}`;
  const chips = player.debtChips.map((id, i) => <ChipArt key={i} size={size} color={id ? lookOf(state.players, id).color : undefined} letter={id ? [...nameIn(state, id)][0]?.toLocaleUpperCase() : undefined} />);
  return onOpen
    ? <button type="button" className="chips" aria-label={spoken} onClick={onOpen}>{chips}</button>
    : <span className="chips" role="img" aria-label={spoken}>{chips}</span>;
}

/** What the chips mean and who has them. */
export function ChipsSheet({ state, player, onClose }: { state: ClientGameState; player: ClientPlayer; onClose: () => void }) {
  const m = useCardText().t.modes;
  return (
    <Sheet title={`${player.name}: ${m.chips}`} onClose={onClose}>
      <ul className="chip-list">
        {(player.debtChips ?? []).map((id, i) => (
          <li key={i}>
            <ChipArt size={34} color={id ? lookOf(state.players, id).color : undefined} letter={id ? [...nameIn(state, id)][0]?.toLocaleUpperCase() : undefined} />
            {id ? <><strong>{fmt(m.chipWith, { name: nameIn(state, id) })}</strong><HouseMark look={lookOf(state.players, id)} size={26} /></> : <span>{m.chipOwn}</span>}
          </li>
        ))}
      </ul>
      <p className="sheet-p">{m.chipsHelp}</p>
    </Sheet>
  );
}
