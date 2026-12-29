import type { ReactNode } from "react";
import { CardType, RENT_VALUES, SET_SIZE, PropertyColor, isNoMercy, type GameSettings } from "../../types/game";
import { useCardText } from "../../utils/card-text";
import { fmt, type Vars } from "../../i18n/format";
import type { NoMercyCard } from "../../i18n";
import { RichText } from "../../i18n/RichText";
import { useGameStore, isMonopolyDealDomain } from "../../hooks/useGameStore";
import { ToggleRow } from "../ui/Toggle";
import { ColorTag } from "../cards/ColorTag";
import { Sheet } from "./Sheet";

const COLORS = Object.values(PropertyColor).filter((c) => c !== PropertyColor.Unassigned);

/** The cards No Mercy explains, in the order they matter to a newcomer. */
const MERCY = [
  CardType.Shack, CardType.DoubleRentDual, CardType.Yoink, CardType.ForcedDebt, CardType.Heist, CardType.UnfairTrade, CardType.TaxCollector, CardType.MarketCrash,
  CardType.SuperSlyDeal, CardType.Repossession, CardType.DealBreaker, CardType.ToughLuck, CardType.PassGoGoGo, CardType.GoAgain, CardType.JustSayNo,
];

export function GameRulesModal({ isOpen, onClose, settings }: { isOpen: boolean; onClose: () => void; settings: GameSettings }) {
  const text = useCardText();
  const setSoc = useGameStore((s) => s.setUseSocialistTheme);
  if (!isOpen) return null;
  const { t, soc } = text;
  const r = t.rules;
  const b = t.rulesBody;
  const players = text.vars.players;
  const vars: Vars = {
    ...text.vars,
    end: t.game.endTurn,
    game: soc ? t.socialist.title : t.lobby.title,
    Players: players.charAt(0).toUpperCase() + players.slice(1),
    money: text.type(CardType.Money),
    railroad: text.color(PropertyColor.Railroad),
    utility: text.color(PropertyColor.Utility),
    max: settings.maxHandSize === 999 ? b.unlimitedCards : settings.maxHandSize,
    diffColors: settings.allowDuplicateSets ? "" : b.ofDifferentColors,
  };
  const bold = (children: ReactNode, key: number) => <strong key={key}>{children}</strong>;
  const rich = (s: string, n: number = settings.setsToWin) => <RichText text={s} vars={{ ...vars, n }} emphasis={bold} />;
  const cards: [CardType, string][] = [
    [CardType.PassGo, b.cardPassGo], [CardType.SlyDeal, b.cardSlyDeal], [CardType.ForceDeal, b.cardForceDeal],
    [CardType.DealBreaker, b.cardDealBreaker], [CardType.DebtCollector, b.cardDebtCollector],
    [CardType.Birthday, b.cardBirthday], [CardType.JustSayNo, b.cardJustSayNo], [CardType.DoubleTheRent, b.cardDoubleRent],
  ];
  const mercy = isNoMercy(settings);
  const m = t.modes.rules;
  Object.assign(vars, { shack: text.type(CardType.Shack), no: text.type(CardType.JustSayNo) });
  const list = (items: string[]) => <ul>{items.map((s, i) => <li key={i}>{rich(s)}</li>)}</ul>;

  return (
    <Sheet wide title={soc ? t.socialist.rulesTitle : r.title} onClose={onClose} footer={<button type="button" className="btn btn-lg btn-block btn-primary" onClick={onClose}>{r.gotIt}</button>}>
      <div className="prose">
        {!isMonopolyDealDomain && <ToggleRow label={t.socialist.title} checked={soc} onChange={setSoc} />}
        <h3>{r.overview}</h3>
        <p>{rich(mercy ? m.overview : soc ? t.socialist.overview : b.overview)}</p>
        <h3>{r.setup}</h3>
        <ol>{(mercy ? m.setup : [b.setupShuffle, b.setupDeal, b.setupDrawPile, b.setupFirstPlayer]).map((s, i) => <li key={i}>{rich(s)}</li>)}</ol>
        <h3>{r.turnStructure}</h3>
        <dl>
          <dt>{r.drawPhase}</dt><dd>{rich(mercy ? m.draw : b.drawPhase, settings.drawCardsPerTurn)}</dd>
          <dt>{r.playPhase}</dt><dd>{rich(mercy ? m.play : b.playPhase, settings.movesPerTurn)} {!mercy && rich(b.turnEnds)} {!settings.wildcardFlipCountsAsMove && rich(b.freeWilds)}</dd>
          <dt>{r.discardPhase}</dt><dd>{rich(mercy ? m.end : b.discardPhase)}</dd>
        </dl>
        <h3>{r.winning}</h3>
        <p>{rich(b.winning)} {rich(mercy ? m.winning : b.winningSetsOnTable)}</p>
        {mercy && <><h3>{m.debtTitle}</h3>{list(m.debt)}</>}
        <h3>{soc ? t.socialist.stateAssetSets : r.propertySets}</h3>
        <table className="rents">
          <thead><tr><th>{b.tableColor}</th><th>{b.tableSet}</th><th colSpan={4}>{text.type(CardType.RentDual)}</th></tr></thead>
          <tbody>
            {COLORS.map((c) => (
              <tr key={c}>
                <td><ColorTag color={c} /></td><td>{SET_SIZE[c]}</td>
                {[0, 1, 2, 3].map((i) => <td key={i} dir="ltr">{RENT_VALUES[c][i] ? `${RENT_VALUES[c][i]}M` : ""}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
        <p>{fmt(mercy ? m.shackNote : b.houseHotelNote, vars)}</p>
        <h3>{soc ? r.keyDirectiveCards : r.keyActionCards}</h3>
        <dl>{(mercy ? MERCY.map((type): [CardType, string] => [type, type === CardType.DealBreaker ? b.cardDealBreaker : type === CardType.JustSayNo ? b.cardJustSayNo : t.modes.desc[type as NoMercyCard]]) : cards).map(([type, body]) => <div key={type}><dt>{text.type(type)}</dt><dd>{rich(body)}</dd></div>)}</dl>
        <h3>{r.paymentRules}</h3>
        {list(mercy ? m.pay : [b.payPayerDecides, b.payOnTableOnly, b.payMoneyToBank, b.payPropertyToArea, b.payNoChange])}
        <h3>{soc ? t.socialist.generalAssetWildcards : r.propertyWildcards}</h3>
        {list(mercy ? m.wilds : [b.wildDual, b.wildMulti, b.wildMoveDuringTurn, b.wildNoValue])}
      </div>
    </Sheet>
  );
}
