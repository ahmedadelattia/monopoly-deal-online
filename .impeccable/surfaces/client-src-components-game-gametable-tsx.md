---
version: 1
slug: "client-src-components-game-gametable-tsx"
primary_target: "client/src/components/game/GameTable.tsx"
related_targets: []
---

# Game table

Mode: Operate. Friends mid-game on phones, tablets and laptops. Job: know whose turn it is, what changed, and what to do next. Constraints: every setting and both themes keep working; 15 languages, two right-to-left.

## Direction contract

THESIS: A colour set is a city block and each card is a lot, so what is missing is as visible as what is owned. Refuses the dark felt table with overlapping fans.
OWN-WORLD: Zoning map. Pale ground tint for other people's land; one solid saturated field for yours; flat zone colours, thin ink parcel lines, small square corners, highway-sign lettering (Barlow, Barlow Condensed). All card art is original. No gradients, glass, pills or monospace. One action colour, only on things you can press.
STORY: I see whose turn it is, who owes what and who is still choosing; I pick a card, read it whole, then say play or bank.
FIRST VIEWPORT: Slim bar with code, piles, log, settings. Other players' boards on the pale ground, all at once when there is room, otherwise one at a time under a row of players. A status strip in the middle states the turn and holds End turn. Below it, my solid field: blocks, bank, then the hand in unoverlapped tiers with full names.
SIGNATURE: Empty lots. A block draws its missing cards as dashed lots, and an arriving card settles into its lot and stays marked with who sent it until noticed.
FORM: city zoning map, position 5 of 7 on the grounded list. seed:f4bfc5ab4250fe30
RAISED BY: gate board (a change stays lit until noticed); consumer app surface (the action colour appears only where something can be pressed). Others declined: type specimen, catalogue sleeve, timetable rack, event catalogue all lose legibility on a phone.
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Assumptions
No live answers were available; the owner's brief stood in for the decision page.
