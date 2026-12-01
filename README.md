# EMBERFALL: THE LAST LANTERN

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/belski21-growl/makefun-best-survival-game-20261130-2200/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/belski21-growl/makefun-best-survival-game-20261130-2200/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

A top-down 2D survival game: you are the Lantern Keeper of the Duskwood. Gather Ember Shards, Glowcaps, Moonwood and Resin, craft and raise three Beacon Shrines before the long night, and survive the spectral stag the Hollow — it hunts you harder as night falls. Raise all three shrines to kindle the Dawn Signal and win.

The game is plain static files under `game/` (Canvas 2D, no library, no network request), played with keyboard and mouse, with a day/night cycle, health / hunger / lantern meters, a small inventory, gathering, crafting (Beacon Shrine, Moonwood Barricade, Thorn Trap, Lantern Draught) and a threat that stalks the treeline. All art and names are original, made for this entry. The two typefaces under `game/fonts/` are third-party URW fonts (Nimbus Sans and P052, copyright 2014 (URW)++ Design & Development), renamed for the game.

## Play it

```sh
node serve.ts
# open http://localhost:8080
```

Move with WASD, gather with E, build with 1-3, eat with C, flare with F, roll with Space, pause with Esc.

## Hand it in

`main.ts` (Node 22) copies `game/` and `screenshots/` to `/output` and writes `/output/dossier.json` with the kit's vendored `vendor/makefun-game.ts`:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

Built for the make.fun bounty: https://make.fun/bounty/best-survival-game-20261130-2200

Referral code: `f07sgmym`
