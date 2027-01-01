# Context

Why Jedi Games is built the way it is. Read this before changing the look,
the data model, or how a game works. [README.md](README.md) covers running the
project; [AGENTS.md](AGENTS.md) covers rules for coding agents.

## What this is

This is a personal project, tested on the deployed website with friends and family so everyone can play and share feedback together.

It isn't for sale. It also serves as a test bench for AI models: the same kind of
game, with well-known rules, makes it easy to judge what a model built.

A shelf of small browser games you play against friends. Each game is a
"cartridge" on the home page. Players sign in with Google, a username and
password, or as a guest, then create or join a room.

The games so far:

- **Equation Guess** (slug and code name `eq-guess`), heavily inspired by the
  final game of *The Devil's Plan* season 3.
- **Classic Chess** and **Fischer Random** (Chess960) share a clock and
  room system. Each has a cartridge on the home page.
- **Word Guess** (slug `word-guess`), a solo five-letter word puzzle with a
  daily word, in the style of the popular daily word games but with its own
  name, look and word lists.
- **Dino Run** and **Bowling** each open directly from home and share
  the Reality phone controller and big-screen room system.
- **Hotel Murder** (slug `hotel-murder`), a social deduction game with one
  shared screen and private actions on 4–12 phones.
- **Werewolf** (`werewolf`), a village against a hidden pack on 4–12 phones.
- **Gem Guild** (slug `gem-guild`), a gem-merchant engine-building board game
  for 2–4 phones and one shared screen. Rules in `convex/lib/gemGuild.ts`.

## Tech stack

| Layer | Choice | Why |
| --- | --- | --- |
| Framework | Next.js 16 (App Router), React 19, TypeScript | Server-rendered shell, client islands for live game state. `cacheComponents` and partial prefetching are on. |
| Backend | Convex | Realtime queries keep both players' screens in sync with no socket code. Mutations are transactions, so game rules run on the server where nobody can cheat. Scheduled functions run the turn timers. |
| Auth | Convex Auth v2 (components) | Google OAuth, username + password, and guests. Guests are username-password accounts with generated `guest-xxxxx` credentials, because the anonymous method isn't public. |
| Names | `users.name`, set by `users.setName` | Everyone can pick the name other players see, from the header. Guests pick one before they start. It is separate from the sign-in username, which never changes. Without one, Google players show their first name and others their username. Rules live in `convex/lib/names.ts`. |
| UI | Tailwind CSS v4, shadcn/ui (base-nova style on Base UI), Lucide icons | Base UI has no `asChild`: style links with `buttonVariants`. ToggleGroup values are arrays. |
| Sound | Web Audio API, synthesized in `src/lib/sound.ts` | No audio files to download or license; every effect is a few oscillator notes. |
| Hosting | Vercel + Vercel-managed Convex | Pushing to `main` deploys. `vercel.json` runs `npx convex deploy --cmd 'npm run build'` so backend and frontend ship together. |

## Design decisions

### Look and feel

- **Cartridge shelf.** Games are chunky cartridges (`.cart` in `globals.css`)
  in grid view and cartridge spines (`.spine`) in list view. The cartridge is
  the one loud element; everything else stays quiet.
  Both layouts show the Boardgame, Chess and Reality tags. The tag filter
  and case-insensitive search intersect. Search matches a substring of the
  name, description or tag, so `boa` finds Hotel Murder and Werewolf.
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
  A game can swap the theme while it's open with `playTheme`, which returns a
  function that restores the calm loop. Hotel Murder plays the horror theme:
  a 56 BPM D drone against its tritone, a slow heartbeat, a sparse music box
  and a clashing semitone swell every fourth bar.

### Responsive

Everything must work on a 375px-wide phone. The keypad drops to two rows of
five digits below the `sm` breakpoint, the guessing view stacks, the chess
board fills the width with the move list below it, and
decorations that need room (like the floating tiles on the home page) only
show on wide screens.

### Rooms

The room creator gets a 5-character code and an invite link. The opponent
joins, both wait in the room, and only the creator can start the game. Visitors
to a full or started room see a notice instead.

- **One page per game.** The lobby (`/games/eq-guess`) and every room
  (`/games/eq-guess/CODE`) are one optional catch-all route rendering
  `EqGuessApp`, with the same title bar (`GameBar`), "?" rules dialog and (in
  a room) settings button. Moving between lobby and room uses
  `history.pushState`, which Next.js syncs with `usePathname`, so no page
  loads from the server. The home page links directly to `/games/chess/classic`
  and `/games/chess/fischer-random` for clock setup or joining by code.
  Both use `/games/chess/CODE` for rooms. The old `/games/chess` opens Classic.
- **Shared room pieces.** `src/components/waiting-room.tsx` (code, invite
  link, player slots, Start/Join), `game-bar.tsx`, `room-loader.tsx` (the
  slot-machine loader; each game passes its own symbols) and `confetti.tsx`
  are used by every game. Room codes come from `convex/lib/rooms.ts`.
- **Fast entry.** The browser picks the room code (`newRoomCode`) and
  switches the URL at once, so the room's query starts while `create` or
  `join` runs. The server swaps in a fresh code if the suggested one is
  taken. The loader covers the wait, which is mostly network distance to the
  Convex deployment.
- **Settings.** Only the creator can change them, only before the game
  starts, and the server enforces them. Equation Guess has one, *Guesses must
  be true equations* (`strictGuesses`, off by default). Chess has the time
  control: 10, 5, 3 or custom minutes (1–180), plus +10, +5, none or custom
  seconds a move (0–60). It's picked in the variant lobby and can be changed
  in the room's settings until the game starts.
- **Rules live behind "?"** so the game screen stays clean.

### Fair play

All rules run in Convex mutations. The client checks equations too, but only
to give instant feedback. A player's secret equation never leaves the server
until the match is over, and the opponent's guesses only appear once they have
been marked. Chess has no secrets, so visitors to a started game can watch.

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
- `wordGuessHistory`: one row per finished Word Guess game: daily or
  practice, the date, the answer, every guess and its clues, and hard mode.
  Solo games pass one player to `recordResults`, where no winner means a loss.
- `realityHistory`: one row per account per finished Reality round: which
  game, the score, whether it was a new best, jumps or strikes and spares, length, phone or
  keyboard, and the rivals with their scores. Alone there's no winner, so
  `recordResult` stores the result as `played`, which the win, draw and loss
  totals leave out. Rounds where nobody clears a cactus aren't saved.
- `hotelHistory`: one row per player with their room, role, nights played
  and the murderer’s name. `recordResult` gives every player their team result.
- `werewolfHistory` stores the player's role, nights and pack members.
- `chessHistory`: the variant, who played which color, the winner and how it
  ended, the start and final positions (FEN), every move in SAN, and the
  clock.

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
- A secret equation has exactly one `=`, uses each of `+ - * / ^` at most
  once, starts and ends with a digit, never
  puts two symbols together, has no leading zeros, and is true. `^` is
  worked out first (right to left), then `×` and `÷`, then `+` and `−`, with
  exact fractions.
- A guess only needs the right length and characters, unless the room
  requires guesses to be true equations.
- Clues work like Wordle: greens first, then yellows from the characters
  left over.
- Each phase lasts 5 minutes. Missing the setup deadline loses (or ends with
  no winner if both miss). If both players solve in the same round, the
  match goes to the `tied` phase: both equations and all guesses are shown,
  and each player presses Ready (`readyIds`). When both have, or after
  5 minutes, they write new equations (`attempt` goes up) and play again.
- **Rematch in the same room.** After a match, both players press *Play
  again in this room* (the same `readyIds` as a tie). The room goes back to
  writing equations with `attempt` bumped and `matchAttempt` set to it, so
  each match's history row counts only its own tie replays. A room can hold
  several `eqGuessHistory` rows, and the header shows the room's score.
- **Entry.** Tap a cell, or use the arrow keys, Home and End, to edit
  anywhere in the equation. Typing fills the selected cell and moves right;
  Backspace clears it or the one before. While guessing, the entry row has
  the round number beside it so it lines up with earlier guesses.

The rules live in `convex/lib/eqGuess.ts`, shared by the server and the
browser.

## Chess

- **Own engine.** `convex/lib/chess.ts` generates legal moves, SAN, FEN and
  game endings, shared by the server (which checks every move) and the
  browser (which shows legal targets). The permissively licensed libraries
  don't support Fischer Random castling. Squares are numbers 0–63 with
  a1 = 0. Castling rights are stored as rook files and written in Shredder
  FEN (`HAha`), and a castling move goes from the king to its rook's square,
  like UCI for Chess960, so one code path serves both variants. It's checked
  against the standard perft counts.
- **Fischer Random** picks one of the 960 back rows at random when the game
  starts: bishops on opposite colors, the king between the rooks, Black
  mirroring White. Castling lands king and rook on the classic squares.
- **Colors** are drawn at random when the creator starts the game.
- **Clocks are server-side.** The game stores each side's time and when the
  current turn started. A move takes off the time used and adds the
  increment. A scheduled `flag` function, tagged with the move number, ends
  the game when time runs out. Running out is a draw when the opponent
  couldn't ever checkmate. The browser counts down from when it first saw
  each move, so a device clock that's a few seconds off doesn't matter.
- **The game ends** by checkmate, resignation, time, stalemate, too little
  material, the fifty-move rule, threefold repetition or an agreed draw.
  Offering a draw when your opponent already has one open accepts it, and a
  move clears an open offer.
- **Board.** Tap a piece then a square, or drag. Moves show at once through an
  optimistic update; pieces slide (`.anim-slide`) unless they were dragged.
  Each player sees the board from their own side. Board colors are the
  `--board-*` CSS variables, and the pieces are SVGs drawn for the site
  (`src/components/chess/pieces.tsx`). Move, capture, check and castle each
  have their own sound.

## Word Guess

- **Rules.** Six tries to find a five-letter word. Clues work like Equation
  Guess (greens first, then yellows from the letters left), but a missing
  letter is gray (`--word-miss`), not red, so a full board stays readable.
  Rules are in `convex/lib/wordGuess.ts`.
- **Word lists** are in `convex/lib/words/`, as five-letter words run
  together. `answers.ts` (about 2,000 words) is SCOWL's common words (level
  35 and below) that ENABLE also has, minus simple plurals, past tenses and
  offensive words; only the server imports it. `allowed.ts` (about 8,800
  words) is every five-letter ENABLE word plus SCOWL up to level 70, and the
  browser uses it to reject unknown words at once. We don't use the New York
  Times lists: they're that game's own content.
- **Daily words** follow the player's local date, which the browser sends.
  The server accepts only dates within a day of today in UTC, so nobody can
  ask for tomorrow's word. The order is a shuffle of the answer list seeded
  by the `WORD_SEED` environment variable, so reading the public repo doesn't
  give the answers away. Puzzle #1 is 4 December 2026.
- **The answer stays on the server** until the game ends. A game is created
  by its first guess. Practice keeps the latest game; "New word" lets the
  next guess start another.
- **Hard mode** is a per-player setting (`wordPlayers`): greens must stay put
  and every revealed letter must be used. It can be turned off at any time
  but only turned on before a game's first guess.
- **Stats** (played, win %, streak, best streak, guess distribution) cover
  daily words only. A streak counts days in a row won and stays alive until
  a day is missed.

## Dino Run and Bowling

- The shelf links to `/games/reality/dino-run` and `/games/reality/bowling`.
  Each lobby offers a host button and a phone pairing form. The old
  `/games/reality` link still accepts codes for either game.

- **The URL decides a device's part.** `/games/reality/CODE/screen` is the big
  screen, only for the account that made the room. `/games/reality/CODE` is
  the controller, and the QR code opens it. Accounts can't decide, because the
  same one may be signed in on both. Each controller page has a random
  `padId`, kept in `sessionStorage` so a reload gets its place back.
- **Players share the screen**, each with a phone: up to three in Dino Run and
  five in Bowling (`MAX_PLAYERS` in `convex/lib/reality.ts`), as many lanes as
  fit. Each phone is a row in
  `realityPads`, and loses its place after 15 seconds of quiet. An account can
  play on several phones. Players pick one of nine colors, and `pair`
  refuses one that's taken.
- **Dino Run rounds.** Alone, a jump starts the run, and the keyboard works too. With
  more players, the first jump means ready, and a 3-second countdown starts
  once everyone is; space or a tap on the screen starts without waiting.
  Everyone gets the same seed in their own lane, and whoever lasts longest
  wins. Someone joining during a round waits for the next one, and the run of
  someone who leaves just carries on until it crashes.
- **Jumps go directly to the screen** over a WebRTC data channel
  (`src/lib/pad-link.ts`), because a trip through the server is too slow to
  dodge a cactus. The phone's `realityPads` row carries the handshake, and a Google STUN
  server helps the devices find each other. While that connection isn't up,
  each jump is a `reality.jump` mutation instead.
- **Detecting a jump** (`src/lib/jump-detector.ts`). The detector adds up
  acceleration along gravity to get the phone's upward speed, and a jump is
  that speed passing a threshold. So the phone can be held any way up,
  lowering it doesn't count, and it fires during the lift instead of after.
  Sensitivity changes the threshold. iPhones ask for motion access, only on a
  tap and over HTTPS. Without a sensor, the controller is a tap button.
- **The controller covers the page**, keeps the display awake, and holds the
  music off, since the screen beside it is already playing.
- **Dino Run is checked by replay.** The screen plays at 60 ticks a second
  from a seed the server dealt. At the end it sends the ticks the player
  each player jumped on, and the server replays every run to get the scores. Runs stop at ten
  minutes. Cacti are always at least 62 ticks apart, enough to land and lift
  again. A score goes to whoever holds the phone, or the room's creator on
  the keyboard.
- **Bowling: up to five players, everyone at once.** Lanes stand side by side
  with a first-person view from the foul line.
  The pins sit 280 inches away, with spin taking hold over the final 140 inches.
  The camera follows part of the roll unless reduced motion is enabled.
  Everyone plays at once.
  Ten frames with the usual scoring, highest score wins.
  Any phone or the screen can start a game, and someone who joins late waits for the next one.
  With no phones, the screen's keyboard plays a lane.
- **Throwing** (`src/lib/swing.ts`). The ball starts in the center. Aim with
  one slider or the left and right keys. The player holds the ball on the phone,
  swings and lets go. The hardest pull in the last 0.7 seconds sets the speed
  and turning the wrist sets the spin. Holding means that picking the phone up
  or swinging back can't throw by mistake. Flicking the ball up works too,
  for devices with no sensor. The flick's lean moves the aim and its curve
  sets the spin, and the pad draws the finger's path.
- **The server decides every throw.** A throw can wait for the server, unlike a
  jump, so phones call `bowling.roll` directly and don't use WebRTC. The
  mutation adds a little random stray, more on hard throws, runs the physics in
  `convex/lib/bowling.ts` and stores the pins left. Screens and phones replay
  the stored throw to show it, and hold the score back until it lands.
- `bowlingLanes` has a row per player, kept until the next game starts, so a
  reloaded screen or phone picks up where it was. A game ends when everyone
  still there has finished. The screen can also end it early. Only players who
  finished all ten frames get a place and a line in the history.
- **Adding a Reality game:** add its key to `vRealityGame`, its limit to
  `MAX_PLAYERS`, an entry to `src/components/reality/games.ts`, its art to
  `lobby.tsx`, a cartridge in `src/lib/games.ts`, its rules to `convex/lib/` and `rules.tsx`, its screen to
  `screen.tsx` and its controller to `pad.tsx`. End rounds with `finishRound`
  in `convex/reality.ts`, which handles places, wins and history.

## Hotel Murder

- The host opens `/games/hotel-murder/CODE/screen`. The QR code and manual
  code entry open `/games/hotel-murder/CODE`. One seat per signed-in account
  (including guests). The host can check in on a phone too. A random token
  in local storage identifies that browser across reloads.
- The host screen replaces the moderator. A `hotels` row holds seats and
  private cards in the same order. Only a matching account and phone token
  can read a card or act on it. A player can hide their card on the phone.
  The murderer and assistant privately learn each other’s names and rooms.
- The supplied tutorial transcript omits the setup chart. Suggested defaults
  open one floor of three rooms per player and deal one initial murder marker
  per two players, rounded down. Pick one specialist per player from
  `convex/lib/hotelMurder.ts` in order, up to all seven. Deal one Murderer,
  draw the other seats from the specialists and fill any rest with Tourists.
  With as many specialists as players, one stays unused at random, and only
  the Murderer and Assistant learn which, so either can claim it as a bluff.
  The host can change floors, markers, specialist roles (at most one per
  player) and timers before starting. Roles and keys shuffle separately.
  Initial markers and keys come from the same deck without replacement.
- The game opens with night 1, so the first vote comes after the first clues.
  Night N is followed by day N.
- Each day, survivors discuss and vote at the same time. Votes open the moment
  the day starts, and the day ends once every survivor has voted or after
  120 seconds. Each survivor votes for an unmarked room. A plurality opens it.
  Ties and missing votes can leave all rooms closed. An empty room gets a
  marker. A player voted out loses their key and keeps their role secret.
  Hitting the murderer wins for the innocents. Hitting the Drunk wins for
  the Drunk alone. Otherwise the murderer's side wins at parity with all
  other survivors, or after the fourth day’s vote.
- Every night, all survivors act at the same time on their own phones.
  The night ends when everyone locks in or its timer runs out.
  The Drunk can stay or draw a random vacant key. The Locksmith locks one
  room with no consecutive repeats. The Maid counts survivors on a floor and
  the Window Cleaner in a column. The Detective checks a survivor's floor.
  The Witness watches a floor and learns the relative direction of the
  murderer's room if the attack targeted that floor. Tourists tap Sleep, so
  an idle phone never reveals a role. The Assistant checks a player's floor
  and the result reaches the Murderer at once, before the attack is locked.
  Every other result waits for dawn, which resolves in a fixed order no matter
  who tapped first: the Drunk moves, then the checks read the new rooms, then
  a lock cancels the attack. Otherwise mark the room as empty or murdered,
  eliminate an occupant and check parity.
- Unopened rooms display just a number. Only a player's phone adds a key
  to their room and a check on their selection. Public markers pair the
  number with a label and icon for empty, murder or voted out.
- The host sees only public events, the floor plan, markers and how many
  survivors have locked in, with no occupancy. The finish reveals roles and rooms. Each
  player gets an individual history result. The day (120 seconds)
  and night (45 seconds) are adjustable from 10 to 600 seconds.
  Expired turns skip missing actions. Turn numbers keep increasing on replay.
  The previous rules had no markers, so unfinished legacy games go back to
  check-in with their seats intact. Historical roles still validate.

## Werewolf

Werewolf uses Hotel Murder’s QR lobby, controller token, timers, turn counter,
replay and history flow under its own slug. The optional `hotels.party` field
stores the village. The server validates choices against each private phone
view. Retired games keep their stored records for schema compatibility, but
their rooms, scheduled turns, history and totals are inaccessible.

- **Werewolf.** One wolf per four players, a Seer, an Herbalist and villagers.
  At night wolves can see their pack and vote on a non-wolf victim. The
  Herbalist guards one player with no consecutive repeats. The Seer learns
  whether a player is a wolf. Villagers tap Sleep. By day, everyone still
  alive votes to banish a player. Most votes wins, ties spare everyone.
  The pack wins at parity, the village wins by removing every wolf, and
  unresolved matches draw after one day per starting player.

## Gem Guild

A gem-merchant engine-building board game for 2–5 players. It plays by the
familiar rules of the genre, so people who know such games can start at once.
The name, card list, patrons, wording and look are our own, designed for
screens: flat color, icons and type instead of illustrations.

- **Devices.** Like Hotel Murder: the host opens `/games/gem-guild/CODE/screen`
  on a shared screen and each player joins at `/games/gem-guild/CODE` by QR code
  or room code. The host can play too, on a phone. The screen shows the table.
  A phone shows that player's gems, bonuses, reserved cards and actions.
- **Setup.** Five gems (pearl, lapis, jade, garnet, amethyst) and gold, which is
  wild. Each gem has 4, 5, 7 or 8 tokens with 2, 3, 4 or 5 players. There are
  5 gold, or 6 with 5 players, so the fifth seat can still reserve.
  Three card levels (40, 30 and 20 cards) show four cards each. Deal one more
  patron than there are players. The first player is random.
- **A turn is one action.** Take three different gems; or two of one gem if at
  least four are left; or reserve a card (from the table or unseen from the top
  of a deck, three at most) and take a gold if there is one; or buy a card from
  the table or your reserve.
- **Limits.** End a turn with ten tokens at most, gold included; return the extra.
- **Buying.** Each card owned gives a permanent bonus of its gem, taking one off
  that gem's cost on later cards. Gold covers any gap. Spent tokens go back.
- **Patrons.** At the end of a turn, one patron whose bonuses you meet visits you
  for 3 points. If several qualify, you choose. It isn't an action.
- **End.** The host can set winning points from 1–100 in the waiting room
  (15 by default, including existing rooms). The target carries over on replay.
  At the target, finish the round so everyone has had equal turns. Most
  points wins, then fewest cards bought, then it's shared.
- **Secrets.** Only the owner's phone sees their reserved cards. Others see how
  many. No device gets deck contents.
- **Leaving and stalling.** A player who leaves returns their tokens, is skipped
  from then on and can't win. The last player left wins. The host can skip a
  turn or set a turn limit; a skipped turn still counts toward the round.
- **After a game.** The host can play again with the same players or go back to
  the waiting room to change them. Everyone gets a row in match history.

## Adding a game

1. Add a cartridge to `src/lib/games.ts` (slug, name, description, Lucide
   icon, color).
2. Build its page as an optional catch-all route under
   `src/app/games/<slug>/` and its components under `src/components/<slug>/`.
   Reuse `GameBar`, `WaitingRoom`, `RoomLoader` and `Confetti`.
3. Put its backend in `convex/<game>.ts` and its live-match tables in
   `convex/schema.ts`.
4. Give it a history table, add the table name to `games.historyTable` and
   `gameHistory.detailId`, call `recordResults` when a match ends, add a
   case to `history.mine`, and show its detail in
   `src/components/match-history.tsx`.
5. Use the shared motion classes and `play()` sounds so it feels like the
   rest of the shelf, and check it at 375px wide.
