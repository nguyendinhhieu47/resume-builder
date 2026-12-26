# Layout of pricing, account, credits and order pages

**Why.** The owner found `/pricing` unattractive and `/settings/account` and `/settings/credits` full of empty
space: the cards stop at 720px and 920px, and a large green block pushes the packs below the first screen.
The order page was added to the same request. Approved from mockups on 2026-12-26.

**Goal.** Same content and same behaviour in a layout that uses the width. No change to prices, orders, credits,
contracts or the backend.

## Approaches for `/pricing`

- **A, chosen:** two cards side by side, "Free 0đ" and "EzCV AI credits". The packs are radio rows with one
  button that names the credits and the price. Shows that a CV is free and only AI costs money.
- **B:** four cards in a row, each with its own button. One press fewer, but it reads like subscription tiers.

## What each page does

- **Pricing:** headline and shapes; the two cards; questions that open and close (`<details>`), with the address
  for help beside them. How the free credits are given is one of the questions. Without credits on this server the
  cards are stacked and nothing is said about buying.
- **Buying (`PackList`, on pricing and credits):** native radios. Chosen at first: the pack in `?pack=`, else the
  middle one. "Best price per credit" only on the pack for which it is true. No "most popular": nothing shows it.
- **Account:** profile on the left; email, password, other devices and deletion as rows on the right.
- **Credits:** balance (with a bar of free and bought) and buying on the left, history on the right.
- **Order, while it can be paid:** QR code with pack and price on the left; state with the countdown and the
  transfer details on the right, the transfer content most prominent. On a phone the details come before the QR
  code, because a phone cannot scan its own screen.
- **Order, otherwise:** what happened on the left, the order on the right. A short payment shows a bar.

## Kept from before

- `/pricing` and `PackList` load no React Aria.
- The purchase problem stays mounted outside the states of the packs, takes a lost focus and scrolls into view.
- All shop states: loading, failed, open, soon, paused, off, unlimited. `?from=` gives the way back.
- The order's status line stays mounted, so that the arrival of the money is read out.
- Free and bought credits apart, and why free ones rest or were not given; Gemini is named; credits do not expire.
