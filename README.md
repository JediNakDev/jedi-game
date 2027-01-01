# Jedi Games

A shelf of small browser games to play with friends. Live at
https://jedi-game.vercel.app.

This is a personal project, tested on the deployed website with friends and family so we can play and share feedback together.

## Games

- **Equation Guess.** Two players each hide a true nine-cell equation, then
  take turns guessing each other's. Every guess comes back lit green, yellow or
  red, and the first to crack the other's equation wins. Heavily inspired by
  the final game of *The Devil's Plan* season 3.
- **Classic Chess.** Play a friend in real time. Choose a clock and increment.
- **Fischer Random.** Start a Chess960 match directly from the home page.
  Both players get the same shuffled back row and the same clock options.
- **Word Guess.** A solo five-letter word puzzle: six tries, green, yellow and
  gray clues, a new daily word at your midnight, unlimited practice words,
  hard mode, streaks and a shareable result grid.
- **Dino Run.** Scan the screen code with your phone. Lift the phone or
  jump to clear the cacti. Up to three people can race on one screen.
- **Bowling.** Pair a phone with the big screen. Aim with one slider, hold the ball on your phone, then swing
  and release your thumb.
  Watch the ball travel down a longer lane in first person and hook near the pins.
  Up to five people bowl side by side.
- **Hotel Murder.** Find the murderer's room in four days. Discuss clues,
  vote for a room at dusk and follow private night prompts on 4–12 phones.
  The shared screen runs the game. Each floor has three numbered rooms.
  Revealed tiles show an open door, a crime scene or a ballot.
  Customize the roles, open floors, initial murder markers and timers before
  starting. The suggested setup is adjustable because the tutorial transcript
  omits the printed setup chart. See the [Thai tutorial playlist](https://www.youtube.com/playlist?app=desktop&list=PLTSYjQBRAScA).
- **Werewolf.** 4–12 players. Hunt with the pack or protect the village.
  Your phone handles night actions and daytime votes without a narrator.
- **Gem Guild.** 2–5 players. Collect gems, buy cards and win patrons.
  When someone reaches 15 points, finish the round. Most points wins.

Hotel Murder, Werewolf and Gem Guild use one shared screen, a QR code and one
account per phone. Guest accounts work. The host can set the timers before starting.

## Features

- Filter games by Boardgame, Chess or Reality. Search also matches partial tags like `boa`.
- Sign in with Google, a username and password, or play as a guest
- Rooms with a shareable code; the creator starts the game once both players are in
- Room settings, like requiring every guess to be a true equation, the chess clock or Gem Guild's winning points (15 by default, adjustable to 1–100)
- Realtime play with server-side rules and turn timers
- Match history across every game, with win, draw and loss totals
- Animations, synthesized sound effects and background music, each with its own off switch (and still for reduced-motion users)
- Light, dark and system themes; works on phones

## Tech stack

Next.js 16 (App Router) · React 19 · TypeScript · Convex · Convex Auth ·
Tailwind CSS v4 · shadcn/ui · Lucide icons · Web Audio API · Vercel

The reasons behind these choices, the design system and the data model are in
[CONTEXT.md](CONTEXT.md).

## Run locally

```bash
npm install
npx convex dev   # first run sets up a deployment and writes .env.local
npm run dev      # in a second terminal
```

Open http://localhost:3000. Google sign-in also needs `AUTH_GOOGLE_CLIENT_ID`
and `AUTH_GOOGLE_CLIENT_SECRET` set on the Convex deployment. Set `WORD_SEED`
to any secret string (`npx convex env set WORD_SEED ...`) to shuffle Word
Guess's daily words; without it the order is guessable from the source.

## Deploy

Pushing to `main` deploys to Vercel. The build runs
`npx convex deploy --cmd 'npm run build'`, so the Convex backend ships with the
site. Vercel needs `CONVEX_DEPLOY_KEY` set.

## Credits

Word Guess's word lists come from [SCOWL](http://wordlist.aspell.net)
(Copyright 2000-2018 Kevin Atkinson; full notice in
`convex/lib/words/answers.ts`) and the public-domain ENABLE word list.

## Contributing

Want to add a game or fix something? Open an issue or a pull request. See
"Adding a game" in [CONTEXT.md](CONTEXT.md) for the steps.
