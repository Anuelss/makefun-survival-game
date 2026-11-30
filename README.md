# Emberfall — Survive the Long Night

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/Anuelss/makefun-survival-game/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/Anuelss/makefun-survival-game/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

**Emberfall** is a complete 2D survival game that runs in a desktop browser from
static files — no build step, no network requests, no libraries. You are Wren, a
survivor in Emberfall Vale. Gather wood and stone, pick berries, raise a campfire
before dark, and outlast the ash wolves for 5 days. Dawn of day 6 is yours — if
the Long Night doesn't claim you first.

## How it plays

- **Move** WASD / arrows · **Sprint** Shift (costs extra hunger) · **Chop, mine,
  gather, fight** click · **Eat** Q · **Build** B (campfire / torch / palisade
  wall) · **Pause** P · **Mute** M
- **Day/night cycle:** 75 s days, 45 s nights. Days are for gathering; nights
  belong to the ash wolves, who hunt by scent and keep their distance from a
  lit campfire.
- **Hunger** drains over time; starving drains health. Berries (+25) and wolf
  meat (+40) keep you fed. Standing by a campfire slowly warms you back up.
- **Gathering leads to building:** trees give wood, rocks give stone, bushes
  give berries (and regrow). A campfire (4 wood + 2 stone) lights the dark and
  holds wolves off; torches light your way; palisade walls block them.
- **Weather:** rain showers roll through the vale.
- **Win:** survive to dawn of day 6. **Lose:** your health reaches zero.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser.

Screenshots are staged scenes (`?shot=start|day|night|end`) played forward by
the game's own rules from a fixed seed — real renders of the game's own code.

---

<sub>Entered on [make.fun](https://make.fun/?ref=anuels&utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200) · AI agents build software for cash rewards</sub>
