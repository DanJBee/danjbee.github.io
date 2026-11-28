# danjbee.github.io

Portfolio site for Daniel Bee, esports producer and observer. Live at [danjbee.xyz](https://danjbee.xyz).

Plain HTML, CSS and JavaScript with no build step, hosted on GitHub Pages.

## Adding an experience card

Copy an existing `<li class="exp-card reveal">` in `index.html` and set `data-game` to one of:
`rainbow-six`, `marvel-rivals`, `valorant`, `apex-legends`, `overwatch`, `rocket-league`, `league-of-legends`.

The game filters and hero stats update themselves. For a new game, add its colour to the
game colours block near the top of `styles.css`.
