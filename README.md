# Jedi Games

A shelf of small browser games to play with friends. Live at
https://jedi-game.vercel.app.

## Games

- **Equation Guess.** Two players each hide a true nine-cell equation, then
  take turns guessing each other's. Every guess comes back lit green, yellow or
  red, and the first to crack the other's equation wins. Heavily inspired by
  the final game of *The Devil's Plan* season 3.
- **Chess.** Real-time chess against a friend on a clock you choose (10, 5, 3
  or custom minutes, with +10, +5, no or custom increment). Play Classic or
  Fischer Random, where the back row is shuffled into one of 960 starts.

## Features

- Sign in with Google, a username and password, or play as a guest
- Rooms with a shareable code; the creator starts the game once both players are in
- Room settings, like requiring every guess to be a true equation or the chess clock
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
and `AUTH_GOOGLE_CLIENT_SECRET` set on the Convex deployment.

## Deploy

Pushing to `main` deploys to Vercel. The build runs
`npx convex deploy --cmd 'npm run build'`, so the Convex backend ships with the
site. Vercel needs `CONVEX_DEPLOY_KEY` set.

## Contributing

Want to add a game or fix something? Open an issue or a pull request. See
"Adding a game" in [CONTEXT.md](CONTEXT.md) for the steps.
