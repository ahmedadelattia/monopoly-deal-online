---
version: 1
slug: "client-src-components-game-gametable-tsx"
primary_target: "client/src/components/game/GameTable.tsx"
related_targets: []
---

# Game table

Mode: Operate. Phones first (390x844 upright), then tablet and laptop. Friends at game night, some new to the game. Job: know whose turn it is, what just moved, and what to do next. Must survive: 15 languages with two right-to-left, the Co-Opoly theme, every setting, spectating.

## Direction contract

THESIS: Friends live on one street, and what you are owed is driven to your door. Refuses the green felt with fanned cards and the app-style list of panels.
OWN-WORLD: 1950s-60s painted city picture book. Flat gouache shapes: sky blue #8fd0e6, lot green #2f8f5b, road navy #1d2b4f, tomato #e4432d, sun yellow #f6b81f. Londrina Solid cut-paper lettering for names and headlines, Figtree for reading text, Jost on the cards. Few drawings, simple and geometric, never cute. Yellow is the only button colour and is used only on things you can press. No gradients, glass, pills, monospace or cream ground.
STORY: I see whose house is active, what is on the road and who sent it; I pick a card, it grows and says what it does; I play it or bank it, then end my turn.
FIRST VIEWPORT: Phone, top to bottom. (1) One row with every opponent: name, completed sets, a mark per colour set, whose turn it is. (2) One opponent's house at a time, their real cards big; swipe, arrow or tap a name for the next, with the neighbours' house edges showing. (3) The navy road: turn, plays left, countdown, End turn; requests and vans use it. (4) My green lot: my sets as stacked cards with dashed places for missing ones, and my bank. (5) My whole hand, front row whole and the rest as readable card tops. Wider screens show as many whole houses as fit at 340px or more, never a cut one: all of them if possible, and then without tabs, arrows or swipe, with sets, hand count and turn on the house sign. In landscape the houses fill the top, and below the road my lot and my hand stand beside each other. Cards never shrink to fit more players: a house or lot that no longer fits by measurement turns to card tops all at once, then stacks equal notes, folds finished sets, and only then scrolls with a "More" button.
SIGNATURE: The delivery van. Payments, steals, swaps and birthday money leave the sender's house as real cards beside a van with the sender's name, cross the road for one to two seconds, seen by everyone, then settle in the receiver's stacks. No tap needed.
FORM: painted city picture book, position 7 of 7 on the grounded list. seed:d9676e0fd0b9a249
RAISED BY: streaming wall (the picked card grows and explains itself while the rest goes quiet); monochrome product (one button colour, only on pressable things).
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Owner's choices (live, 2026-12-28)
Chose this table over a sticker album, airport signs and a classic card table. Approved the sketched cards as drawn: white card edge, thin inner frame, value circle top left (and upside down bottom right on money, rent and action cards), colour band with the full name, rent table, two-colour rent ring, name inside a ring on action cards.
Rejects: feels like an app, too busy, too plain, hard for newcomers.
Known flaw in the sketch to fix: dashed places covered the second line of a name.

Layout, chosen after the first build: "It doesn't scale well. Show only one and swipe to show each one." The shown house never changes under a touch, a choice or a payment.

Later, for big screens: "show more houses" side by side. Phones in either position keep one. Everyone in sight: widths follow what each house needs, and the playing or targeted house is marked, not moved. Still collapses per house, only when its big cards do not fit.

A turn ends only when its player presses End Turn (or time runs out). Without plays left the road says so, the hand goes grey, and End Turn is outlined. After a charge to several people the road shows one receipt: each payer, their cards, the total. It borrows its row from the hand, so no property or bank card moves. "What happened" stands on my lot, one tap from the table.
