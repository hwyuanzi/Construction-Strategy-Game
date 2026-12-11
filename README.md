# Last Brick

Last Brick is a turn-based strategy game about finishing buildings. Players share the same construction sites, and whoever places the last brick on a building earns all its stars.

Play solo against the computer or share one device with 2 to 6 players. The game runs entirely in the browser. Haowen Yuan created Last Brick for NYU’s Heuristic Problem Solving course and the Dr. Ecco game collection.

![A golden brick lands on the Last Brick tower and earns seven stars](drecco/thumbnail.png)

[Play locally](#play-locally) · [Game rules](#game-rules) · [Project structure](#project-structure) · [Development](#development) · [Dr. Ecco submission](#dr-ecco-submission)

## Play locally

Use Node.js **22.12 or later in the 22.x series** and npm. Install the locked dependencies and start the dev server from the repository root.

```sh
git clone https://github.com/hwyuanzi/Construction-Strategy-Game.git
cd Construction-Strategy-Game
npm ci
npm run dev
```

Open [localhost:5173](http://localhost:5173) or the URL printed by Vite. The game opens in **Normal** mode against the computer. To play from a single file, run `npm run build:drecco` and open `dist/drecco/iframe.html` directly in your browser.

- **Play with friends.** Choose **New game** → **Pass & play**, select 2 to 6 players, and choose **Start game**. Hand the device to the next player when their name is marked **Current turn**.
- **Play against the computer.** Choose **New game** → **Vs. computer**, select a difficulty and who goes first, then choose **Start game**.
- **Change the city.** Use **New game** to choose 1 to 12 building sites and set a shared per-turn limit from 1 to 30 bricks. The default city has a House, a Workshop, and a Tower.
- **Read the rules or turn on sound.** Open **How to play** for the rules and an illustrated scoring example. Sound starts off. The speaker button enables or mutes it.

## Game rules

### Goal

Collect the most stars in **6 rounds**. Everyone gets one turn per round. The person who finishes a building earns its full star value, even when other players helped build it. After the last round, players with the same score share a rank.

### Take a turn

1. Find **Current turn** on the player board above the map. Each player card shows stars, remaining bricks, skips, and bonus-card availability.
2. Choose how many bricks to place. Each player starts with **30 bricks for the whole game** and can use up to **10 per turn** by default.
3. Select **one** building using its letter on the map or its matching row under **Building sites**. You spend only the bricks that fit, and play moves to the next player.

**Example.** A House needs four more bricks. Mia places three. Leo places the last brick on the next turn, so Leo earns both stars.

Choose **Skip turn** to use one of your two skips and lose half of your remaining bricks. The loss rounds up, so 15 bricks cost 8. When you have no legal build, **Pass turn** lets you keep your supplies and skips.

### Building sites

After you build, untouched sites of the same type cool down for one turn. The next player can continue any site you worked on that still needs bricks. The affected building row shows **Cooldown** or the number of turns until it reopens.

A finished site stays closed until every player, including the player who finished it, takes one more turn. Skips and passes count. The site then reopens with zero bricks placed.

| Building | Bricks left at the start | Bricks needed after reopening | Stars for finishing |
| --- | ---: | ---: | ---: |
| House | 4 | 5 | 2 |
| Library | 6 | 7 | 3 |
| Workshop | 6 | 9 | 4 |
| Apartments | 10 | 12 | 5 |
| Tower | 14 | 15 | 7 |

### Bonus cards

Each player starts every round with one **Double Load** and one **Split Build**. You can use each card once that round. Pick a card before building. After the first card, you can play the other card as a separate build or choose **End turn**. Both builds share your turn's brick limit. If you run out of bricks or open sites for the second card, your turn ends automatically.

| Card | Effect |
| --- | --- |
| **Double Load** | Each brick spent from your supply places up to two bricks at one site. Choose 5 to place up to 10. The turn limit applies to the bricks taken from your supply. |
| **Split Build** | Choose bricks and queue the first site. Then choose bricks and a different site. Both placements resolve together and share the turn limit. Use **Undo** to clear the first site before submitting. |

## Computer strategies

| Difficulty | How it chooses |
| --- | --- |
| **Easy** | Picks the largest immediate star reward. When it can't finish a site, it favors a larger future reward. |
| **Normal** | Looks up to three moves ahead using the projected stars, opportunities to finish buildings, and remaining resources. |
| **Hard** | Uses iterative deepening, alpha–beta pruning, and a cache to look up to twelve moves ahead. It runs in a Web Worker with a 180,000-node search budget and falls back to Normal if the worker fails or times out. |

Open **Think it through** under the building list for a move suggestion. In two-player games, it shows both Easy and Normal suggestions.

## Project structure

| Path | Responsibility |
| --- | --- |
| [`src/game/`](src/game/) | TypeScript rules engine, move planner, and Hard-mode Web Worker. The computer and UI use the same rules engine. |
| [`src/ui/`](src/ui/) | React interface, Canvas city map, in-game guide, and synthesized audio. |
| [`src/styles.css`](src/styles.css) | Responsive layout, glass surfaces, and motion and transparency preferences. |
| [`src/game/engine.test.ts`](src/game/engine.test.ts) | Unit tests for rules and strategy. |
| [`tests/game.spec.ts`](tests/game.spec.ts) | Chromium gameplay and interface tests. |
| [`drecco/`](drecco/) | Source metadata and thumbnail for the course site. |
| [`scripts/package-drecco.mjs`](scripts/package-drecco.mjs) | Assembles the course folder and ZIP with third-party notices. |

## Development

Install Playwright's Chromium browser once before running the browser tests.

```sh
npx playwright install chromium
npm test
npm run test:e2e
npm run build
```

| Command | What it does |
| --- | --- |
| `npm test` | Runs the Vitest rules and AI tests. |
| `npm run test:e2e` | Uses the local Vite server on port 5173 and tests gameplay, desktop and mobile layouts, sound, and keyboard focus in Chromium. |
| `npm run build` | Checks types and builds the standard static site to `dist/`. |
| `npm run preview` | Serves the standard production build locally. Run it after `npm run build`. |
| `npm run build:drecco` | Builds the self-contained game at `dist/drecco/iframe.html`. |
| `npm run package:drecco` | Builds the standalone HTML and assembles the course submission. Requires the `zip` command. |

When changing a rule, update the engine tests, the [in-game guide](src/ui/Guide.tsx), and the [course game description](drecco/index.md) alongside this README.

## Dr. Ecco submission

Run the packaging command from the repository root after the standard build. The standard build clears `dist/`. The packaging command needs `zip` on your PATH.

```sh
npm run package:drecco
unzip -t dist/drecco/last-brick.zip
```

```text
dist/drecco/
├── iframe.html
├── last-brick.zip
└── content/games/2026/last-brick/
    ├── iframe.html
    ├── index.md
    └── thumbnail.png
```

- Open **`content/games/2026/last-brick/iframe.html`** directly in a browser to test the submission copy. It embeds the JavaScript, CSS, fonts, Hard-mode worker, and third-party notices.
- **`last-brick.zip`** contains the `last-brick/` folder with the three submission files.
- **`index.md`** contains the game title, author credit, rules, and iframe height for the course site.
- **`thumbnail.png`** is the 640 × 480 animated PNG (APNG) used in the Dr. Ecco game list. It loops every 4.2 seconds.

To preview the course page, copy the generated `last-brick/` folder to `content/games/2026/` in a local checkout of Dr. Ecco. With Zola 0.19 or newer installed, run `zola serve` from that checkout and open the [local Last Brick page](http://127.0.0.1:1111/games/2026/last-brick/). Check the embedded game and the site's **Open Game in Popup Window** button.

For submission, add the three generated files under `content/games/2026/last-brick/` in your Dr. Ecco fork and open a pull request into `shela-wu/drecco` on `master` titled **2026: Last Brick**. You can also send the ZIP to the course maintainer. [Dr. Ecco contribution guide](https://github.com/shela-wu/drecco/blob/master/CONTRIBUTING.md)
