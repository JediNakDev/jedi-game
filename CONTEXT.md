# Context

Why Jedi Games is built the way it is. Read this before changing the look,
the data model, or how a game works. [README.md](README.md) covers running the
project; [AGENTS.md](AGENTS.md) covers rules for coding agents.

## What this is

A shelf of small browser games you play against friends. Each game is a
"cartridge" on the home page. Players sign in with Google, a username and
password, or as a guest, then create or join a room.

The first game is **Equation Guess** (slug and code name `eq-guess`), heavily
inspired by the final game of *The Devil's Plan* season 3.

## Tech stack

| Layer | Choice | Why |
| --- | --- | --- |
| Framework | Next.js 16 (App Router), React 19, TypeScript | Server-rendered shell, client islands for live game state. `cacheComponents` and partial prefetching are on. |
| Backend | Convex | Realtime queries keep both players' screens in sync with no socket code. Mutations are transactions, so game rules run on the server where nobody can cheat. Scheduled functions run the turn timers. |
| Auth | Convex Auth v2 (components) | Google OAuth, username + password, and guests. Guests are username-password accounts with generated `guest-xxxxx` credentials, because the anonymous method isn't public. |
| UI | Tailwind CSS v4, shadcn/ui (base-nova style on Base UI), Lucide icons | Base UI has no `asChild`: style links with `buttonVariants`. ToggleGroup values are arrays. |
| Sound | Web Audio API, synthesized in `src/lib/sound.ts` | No audio files to download or license; every effect is a few oscillator notes. |
| Hosting | Vercel + Vercel-managed Convex | Pushing to `main` deploys. `vercel.json` runs `npx convex deploy --cmd 'npm run build'` so backend and frontend ship together. |

## Design decisions

### Look and feel

- **Cartridge shelf.** Games are chunky cartridges (`.cart` in `globals.css`)
  in grid view and cartridge spines (`.spine`) in list view. The cartridge is
  the one loud element; everything else stays quiet.
- **Palette.** Paper `#eceef6` and ink `#1d1b3f` in light mode, `#14132a` and
  `#ededf8` in dark. Colors are CSS variables in `globals.css`; never hard-code
  them in components.
- **Clue colors.** `--eq-green` (right place), `--eq-yellow` (elsewhere),
  `--eq-red` (absent), like the show's traffic lights.
- **Type.** Bricolage Grotesque, extra-bold with tight tracking for headlines.
- **Theme.** System, light or dark, cycled by the header toggle and saved in
  `localStorage` (`theme`). An inline script in `<head>` applies it before
  paint so it never flashes.
- **Copy.** Short, plain, second person. Error messages say what happened and
  what to do next. Skip notes that state the obvious.

### Motion and sound

- **Animations are CSS keyframes** in `globals.css` (`.anim-rise`,
  `.anim-drop`, `.anim-flip`, `.anim-pop`, `.anim-shake`, `.anim-slam`, and
  others), all behind `prefers-reduced-motion: no-preference`. With reduced
  motion on, the page looks the same, just still. Stagger with the `--delay`
  or `--i` CSS variables.
- **Replay by remounting.** To replay an animation when data changes, change
  the element's `key`. Equation cells key on their character and mark, so a
  typed digit pops and a new clue flips.
- **Sounds are synthesized** and only play after the player has interacted
  with the page, as browsers require. The speaker toggle in the header mutes
  them (`localStorage` key `sound`). A game plays sounds on state changes it
  sees from Convex, never for the state a page loads with.
- **Background music is synthesized too** (`src/lib/music.ts`): a calm
  88 BPM loop of four chords (Am9, Fmaj7, Cmaj7, G6) with a pad, bass,
  arpeggio and hi-hat, queued by a lookahead scheduler. `MusicPlayer` in the
  root layout keeps it playing across pages, starts it on the first click or
  key press, and pauses it while the tab is hidden. It's on by default; the
  note toggle in the header turns it off (`localStorage` key `music`),
  separately from sound effects.

### Responsive

Everything must work on a 375px-wide phone. The keypad drops to two rows of
five digits below the `sm` breakpoint, the guessing view stacks, and
decorations that need room (like the floating tiles on the home page) only
show on wide screens.

### Rooms

The room creator gets a 5-character code and an invite link. The opponent
joins, both wait in the room, and only the creator can start the game. Visitors
to a full or started room see a notice instead.

- **One page per game.** The lobby (`/games/eq-guess`) and every room
  (`/games/eq-guess/CODE`) are one optional catch-all route rendering
  `EqGuessApp`, with the same title bar, "?" rules dialog and (in a room)
  settings button. Moving between lobby and room uses `history.pushState`,
  which Next.js syncs with `usePathname`, so no page loads from the server.
- **Fast entry.** The browser picks the room code (`newRoomCode` in
  `convex/lib/eqGuess.ts`) and switches the URL at once, so the room's query
  starts while `create` or `join` runs. The server swaps in a fresh code if
  the suggested one is taken. A slot-machine loader covers the wait, which is
  mostly network distance to the Convex deployment.
- **Settings.** Rooms have one setting, *Guesses must be true equations*
  (`strictGuesses`, off by default). Only the creator can change it, only
  before the game starts, and the server enforces it on every guess.
- **Rules live behind "?"** so the game screen stays clean.

### Fair play

All rules run in Convex mutations. The client checks equations too, but only
to give instant feedback. A player's secret equation never leaves the server
until the match is over, and the opponent's guesses only appear once they have
been marked.

### Match history

History is split into a generic layer every game shares and a table per game:

- `games`: one row per game, with `slug`, `name`, and `historyTable` (the
  name of that game's own history table). Rows are created the first time a
  match of the game finishes, and the code is the source of truth.
- `gameHistory`: one row per player per finished match, with `userId`,
  `gameId`, `result` (`win`, `draw` or `loss`), and `detailId`, which points
  to the match's row in the game's own history table.
- `eqGuessHistory`: Equation Guess's own table, with both secrets, who won,
  why, and how many attempts and rounds it took. One row per match, shared by
  both players' `gameHistory` rows.

`recordResults` in `convex/history.ts` writes the generic rows.

The **Your matches** page (`/history`, linked from the header and the end of a
match) shows win, draw and loss totals as clue-colored tiles, then every match
newest first, 15 at a time. `history.mine` reads a page of `gameHistory` rows
and fills in each one from its game's history table by switching on
`games.historyTable`. A new game adds a case there and a way to show its
detail on the page.

## Equation Guess rules

- An equation is exactly 9 cells, one character per cell, from `0-9` and
  `+ - * / ^ =` (shown as + − × ÷ ^ =).
- A secret equation has exactly one `=`, starts and ends with a digit, never
  puts two symbols together, has no leading zeros, and is true. `^` is
  worked out first (right to left), then `×` and `÷`, then `+` and `−`, with
  exact fractions.
- A guess only needs the right length and characters, unless the room
  requires guesses to be true equations.
- Clues work like Wordle: greens first, then yellows from the characters
  left over.
- Each phase lasts 5 minutes. Missing the setup deadline loses (or ends with
  no winner if both miss). If both players solve in the same round, they
  write new equations and play again.

The rules live in `convex/lib/eqGuess.ts`, shared by the server and the
browser.

## Adding a game

1. Add a cartridge to `src/lib/games.ts` (slug, name, description, Lucide
   icon, color).
2. Build its pages under `src/app/games/<slug>/` and its components under
   `src/components/<slug>/`.
3. Put its backend in `convex/<game>.ts` and its live-match tables in
   `convex/schema.ts`.
4. Give it a history table, add the table name to `games.historyTable` and
   `gameHistory.detailId`, and call `recordResults` when a match ends.
5. Use the shared motion classes and `play()` sounds so it feels like the
   rest of the shelf, and check it at 375px wide.
