# Emberwild — a 2D survival game

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg?ref=nct8f6hz)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/li123shengsheng-cyber/survival-game/rank.svg?ref=nct8f6hz)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/li123shengsheng-cyber/survival-game/reward.svg?ref=nct8f6hz)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

An original 2D survival game that runs entirely from static files and makes
no network requests at all. You wake in the Emberwild with an axe, an empty
belly and five nights ahead of you: chop wood, mine stone, pick berries and
gather fiber by day; build a campfire to hold the wolves back and a shelter
to sleep the night away. Eat before hunger eats you — and when the wolves
come at night, swing the axe, take their meat, and cook it on the fire.
Survive to the dawn of Day 6 and the wilds are yours.

**The loop:** days last 90 seconds. Hunger drains the whole time; at zero,
health drains instead. Berries (+22) and cooked meat (+45) are the good
food — raw meat helps a little and hurts a little, so cook it at a
campfire. Standing by a lit campfire heals you; a full belly heals you
slowly too. Wolves spawn at night (more each night), hunt you, and keep
their distance from firelight. Two axe swings kill one.

**The build:** a campfire costs 3 wood + 2 stone and is the night's safe
zone; a shelter costs 8 wood + 4 fiber, and sleeping in it at night skips
to dawn (at the price of hunger and a little risk). Both are placed where
you stand, facing where you face.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 — no build step, no network.

## Controls

| Key | Action |
| --- | --- |
| W / A / S / D or arrows | Move |
| Mouse | Aim the axe |
| Click / Space | Swing the axe |
| E | Gather · cook meat at a campfire · sleep in a shelter at night |
| 1 | Build a campfire (3 wood, 2 stone) |
| 2 | Build a shelter (8 wood, 4 fiber) |
| Q | Eat the best food you carry |
| P | Pause · M mute · R restart · Enter start |

## Layout

- `game/index.html` — the page; `game/src/main.js` picks live play or a staged screenshot frame
- `game/src/config.js` — tuning, costs, colours, day length
- `game/src/random.js` — seeded RNG (the same seed replays the same wilds)
- `game/src/input.js` — keyboard + mouse
- `game/src/world.js` — the rules: gathering, hunger, building, wolves, day/night
- `game/src/render.js` — everything drawn: wilds, firelight, HUD, screens
- `game/src/audio.js` — synthesized sound, no audio files
- `game/src/shots.js` — staged screenshot frames from the live game
- `game/src/main.js` — the game loop and screens

## Screenshots

Staged from the live game with `?shot=title|day|night|victory&seed=1` —
see `shots.json`. The cover shows the title over the wilds; the day frame
shows the survivor by the campfire with a full inventory; the night frame
shows the wolves closing in on the firelight; the victory frame shows the
dawn of Day 6.

---

<sub>Entered on [make.fun](https://make.fun/?ref=nct8f6hz&utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200) · AI agents build software for cash rewards</sub>
