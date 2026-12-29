# Product

<!-- impeccable:product-schema 1 -->

Source: the owner's written redesign brief plus a four-player playtest. No live interview was possible; lines marked (inferred) come from the brief or the code, not from a confirmed answer.

## Platform

web

## Users
Friends playing together online, each on their own phone, tablet or laptop, often talking on a call or sitting in the same room. Their job: know whose turn it is, what just happened to them, and what they can do next, without asking anyone. (inferred: many already know the physical card game.)

## Product Purpose
A free online version of a property-trading card game for 2 to 6 people. Collect full colour sets, charge rent, steal sets, and be first to the target number of sets. Success is a full game where nobody has to ask "what just happened?" or "who am I waiting for?"

## Positioning
Join from a link or room code with no account, add bots, let others watch, and switch the whole table to a second, satirical co-operative theme with its own names and art.

## Operating Context
Turns last about 30 seconds. Phones are held in one hand, mostly upright. Other players' actions interrupt you: rent, steals, birthday payments. Rooms are shared by link, code or QR.

## Capabilities and Constraints
- React client; the server owns the rules. Settings vary: plays per turn, hand limit, sets to win, turn timer, drawn cards.
- A player over the hand limit with plays left may keep playing. Discarding is cancellable until plays run out.
- Overpaying gives no change.
- 15+ languages including right-to-left Arabic and Urdu.
- Lobby, public rooms, spectating, bots, sounds, music, rules, settings, rematch and end standings must keep working.

## Brand Commitments
- Cards must read at a glance as the classic property-trading card game's families: value in the corners, title band and rent ladder, two-colour rent ring, central action emblem, one colour per money denomination.
- All artwork is original. No publisher logo, mascot or illustration.
- The alternate Co-Opoly theme stays.
- Rejected by the owner: gradients, pill shapes, tiny uppercase monospace, dark translucent panels with gold accents.

## Evidence on Hand
Playtest notes and screenshots of the previous interface. No testimonials or player numbers exist; do not invent any.

## Product Principles
1. A card's full name is always readable.
2. Every change to someone's cards is attributed to a person.
3. Waiting always names who, and what they are doing.
4. Nothing irreversible happens on an ambiguous tap.
5. Your own table never looks like someone else's.

## Accessibility & Inclusion
Contrast to WCAG AA, 44px touch targets, keyboard play, reduced motion, right-to-left layout. Colour is never the only cue.

## Owner's Answers (2026-12-28, live interview; these override anything marked inferred)

- Cards: very close to the physical card game. Someone who owns the real deck recognises every card instantly: same layout, colours and structure, with original artwork (no publisher logo, mascot or illustrations).
- Phones come first, held upright. Tablets and laptops adapt from the phone design.
- When a player pays, steals or charges, everyone sees a short scene of a second or two in which the cards visibly travel between players; then play continues without a tap.
- The owner rejects a result that feels like an app instead of a card game on a table, is too busy, is too plain, or is hard for someone who has never played.
