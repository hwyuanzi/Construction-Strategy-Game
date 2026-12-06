# Last Brick

Last Brick is a turn-based strategy game about finishing buildings. Players share the same construction sites, and whoever places the last brick on a building earns all its stars.

Play solo against the computer or share one device with 2 to 6 players. Haowen Yuan created Last Brick for NYU's Heuristic Problem Solving course and the Dr. Ecco game collection.

![Isometric city map in Last Brick](drecco/thumbnail.png)

[Play locally](#play-locally) · [Game rules](#game-rules) · [Project structure](#project-structure) · [Development](#development) · [Dr. Ecco submission](#dr-ecco-submission)

## Play locally

Install Node.js 22 and npm, then clone and start the project.

```sh
git clone https://github.com/hwyuanzi/Construction-Strategy-Game.git
cd Construction-Strategy-Game
npm ci
npm run dev
```

Open [localhost:5173](http://localhost:5173) or the URL printed by Vite. The game opens in **Normal** mode against the computer.

- **Play with friends.** Choose **New game** → **Pass & play**, select 2 to 6 players, and choose **Start game**. Hand the device to the next player when their name is marked **Current turn**.
- **Play against the computer.** Choose **New game** → **Vs. computer**, select a difficulty and who goes first, then choose **Start game**.
- **Change the city.** Use **New game** to choose 1 to 12 building sites and set a shared per-turn limit from 1 to 30 bricks. The default city has a House, a Workshop, and a Tower.
- **Read the rules or turn on sound.** The question-mark button opens **How to play**. Sound starts off, and the speaker button enables or mutes it.

## Game rules

### Goal

Collect the most stars in **6 rounds**. Everyone gets one turn per round. The person who finishes a building earns its full star value, even when other players helped build it. After the last round, players with the same score share a rank.

### Take a turn

1. Check which player is marked **Current turn** above the map.
2. Choose how many bricks to place. Each player starts with **30 bricks for the whole game** and can use up to **10 per turn** by default.
3. Select **one** building using its letter on the map or its matching row under **Building sites**. You spend only the bricks that fit, and play moves to the next player.

**Example.** A House needs four more bricks. Mia places three. Leo places the last brick on the next turn, so Leo earns both stars.

Choose **Skip turn** to use one of your two skips and lose half of your remaining bricks. The loss rounds up, so 15 bricks cost 8. When you have no legal build, **Pass turn** lets you keep your supplies and skips.

### Building sites

After you build, untouched sites of the same type cool down for one turn. The next player can continue any site you worked on that still needs bricks.

A finished site stays closed until every player, including the player who finished it, takes one more turn. Skips and passes count. The site then reopens with zero bricks placed.

| Building | Bricks left at the start | Bricks needed after reopening | Stars for finishing |
| --- | ---: | ---: | ---: |
| House | 4 | 5 | 2 |
| Library | 6 | 7 | 3 |
| Workshop | 6 | 9 | 4 |
| Apartments | 10 | 12 | 5 |
| Tower | 14 | 15 | 7 |

### Bonus cards

The whole table shares one copy of each card. Each player can use one card per game. Select a card before building to spend it on that move.

| Card | Effect |
| --- | --- |
| **Double Load** | Each brick spent from your supply places up to two bricks at one site. Choose 5 to place up to 10. |
| **Split Build** | Choose bricks and a site, then repeat at a different site. Both placements resolve together and share the turn limit. |

## Computer strategies

| Difficulty | How it chooses |
| --- | --- |
| **Easy** | Picks the largest immediate star reward. When it can't finish a site, it favors a larger future reward. |
| **Normal** | Looks up to three moves ahead using the projected stars, opportunities to finish buildings, and remaining resources. |
| **Hard** | Uses iterative deepening, alpha–beta pruning, and a cache to look up to twelve moves ahead. It runs in a Web Worker with a 180,000-node search budget and falls back to Normal if the worker fails or times out. |

Open **Think it through** during a game to compare the Easy and Normal suggestions for the current position.

## Project structure

```text
.
├── src/
│   ├── main.tsx               # React entry point
│   ├── styles.css             # Game layout, responsive styles, and dialogs
│   ├── game/
│   │   ├── engine.ts          # Match state, legal moves, and scoring
│   │   ├── engine.test.ts     # Rules and strategy tests
│   │   ├── planner.ts         # Move selection for all three AI levels
│   │   └── bot.worker.ts      # Background search for Hard mode
│   └── ui/
│       ├── App.tsx            # Match flow, scoreboard, and turn controls
│       ├── Setup.tsx          # Game modes, players, and city settings
│       ├── Guide.tsx          # In-game rules and first-turn example
│       ├── Dialog.tsx         # Shared modal dialog
│       ├── City.tsx           # Interactive city map
│       ├── BuildingArt.tsx    # Building thumbnails
│       ├── town.ts            # Map layout and construction animations
│       ├── townBuildings.ts   # Building illustrations
│       ├── townPainter.ts     # Canvas drawing primitives and projection
│       ├── townScenery.ts     # Trees, street furniture, and vehicles
│       ├── gameAudio.ts       # Sound and music synthesis
│       └── useGameAudio.ts    # Sound opt-in and match audio cues
├── tests/
│   └── game.spec.ts           # Browser tests with Playwright
├── drecco/
│   ├── index.md               # Course site metadata and rules
│   └── thumbnail.png          # Course site preview image
├── scripts/
│   └── package-drecco.mjs     # Assemble the submission folder and ZIP
├── README.md                  # Rules, development, and submission guide
├── index.html                 # HTML entry point for Vite
├── package.json               # Dependencies and npm commands
├── package-lock.json          # Locked dependency versions
├── playwright.config.ts      # Browser test settings
├── postcss.config.mjs         # Tailwind CSS integration
├── tsconfig.json              # TypeScript settings
└── vite.config.ts             # Dev server, production builds, and unit tests
```

The TypeScript engine validates moves and returns the next match state. The React UI displays that state, the Canvas map draws the city, and the computer uses the same engine to evaluate moves. The game runs entirely in the browser.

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
| `npm run test:e2e` | Starts a local test server and checks gameplay, setup, help, sound, and keyboard focus in Chromium. |
| `npm run build` | Checks types and builds the standard static site to `dist/`. |
| `npm run preview` | Serves the standard production build locally. Run it after `npm run build`. |
| `npm run package:drecco` | Builds the standalone HTML and assembles the course submission. Requires the `zip` command. |

When changing a rule, update the engine tests, the [in-game guide](src/ui/Guide.tsx), and the [course game description](drecco/index.md) alongside this README.

## Dr. Ecco submission

Run `npm run package:drecco` from the repository root to build these artifacts. If you're also running the standard build, package the submission last.

```text
dist/drecco/
├── last-brick.zip
└── content/games/2026/last-brick/
    ├── iframe.html
    ├── index.md
    └── thumbnail.png
```

- **`iframe.html`** is the offline game. It embeds the JavaScript, CSS, fonts, Hard-mode worker, and bundled third-party license notices. Open this copy directly in a browser to test the package.
- **`index.md`** contains the game title, author credit, rules, and iframe height for the course site.
- **`thumbnail.png`** is the 320 × 240 image used in the Dr. Ecco game list.

To preview the course page, copy the generated `last-brick/` folder to `content/games/2026/` in a local checkout of Dr. Ecco. With Zola 0.19 or newer installed, run `zola serve` from that checkout and open the [local Last Brick page](http://127.0.0.1:1111/games/2026/last-brick/). Check the embedded game and the site's **Open Game in Popup Window** button.

For submission, add the three generated files under `content/games/2026/last-brick/` in your Dr. Ecco fork and open a pull request into `shela-wu/drecco` on `master` titled **2026: Last Brick**. You can also send the ZIP to the course maintainer. [Dr. Ecco contribution guide](https://github.com/shela-wu/drecco/blob/master/CONTRIBUTING.md)
