<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Jedi Games

Read [CONTEXT.md](CONTEXT.md) first: it holds the tech stack, design
decisions, data model and game rules. Keep it, this file and README.md up to
date when you change any of them.

### Project workflow

This is a personal project.
The owner tests on the deployed website so friends and family can play, test and share feedback together.
Pushing to `main` is part of that testing workflow and triggers the Vercel deployment.
Nothing here is for sale. Games are built to play with friends and family and to compare how well different AI models build them.
When a model is being tested, keep its original commits, rate that work first, and put fixes in separate commits.

### Stack

Next.js 16 App Router, React 19, TypeScript, Convex + Convex Auth v2
(components), Tailwind CSS v4, shadcn/ui (base-nova on Base UI), Lucide
icons, Web Audio API for sound. Deployed on Vercel with a Vercel-managed
Convex project.

### Rules

- **Game logic runs in Convex.** Clients may check input for instant
  feedback, but every rule is enforced in a mutation. Never send a player
  anything they shouldn't see yet (secrets, unmarked guesses).
- **Home page.** Give each chess variant and motion game its own entry in
  `src/lib/games.ts`. Preserve the shared Chess and Reality room URLs.
- **Rules are shared code.** Each game's rules live in `convex/lib/<game>.ts`
  (`eqGuess.ts`, `chess.ts`, `wordGuess.ts`, `dinoRun.ts`, `bowling.ts`,
  `gemGuild.ts`) so the server and browser agree. Room codes come
  from `convex/lib/rooms.ts`; room UI from `waiting-room.tsx`, `game-bar.tsx`
  and `room-loader.tsx`.
- **Phone party games** share `convex/hotelMurder.ts` and the `hotels` table.
  Rules are in `convex/lib/hotelMurder.ts` and `convex/lib/werewolf.ts`.
  Keep unopened rooms number-only on the host. Derive tile illustrations
  from public markers. Never expose unmarked room occupancy or the
  current Hotel Murder night role. Only send legal targets to the acting phone.
  Require the signed-in seat and its phone token for private cards and actions.
  Check turn numbers on both actions and timeouts, including after replays.
  Run `npm test` for changes to the game.
- **Gem Guild** (`gem-guild`) is a gem-merchant engine-building board game. Follow
  the rules in CONTEXT.md exactly; don't add twists. The name, card list, patrons,
  wording and look are our own. Never send deck contents or another player's
  reserved cards to any device. Rules live in `convex/lib/gemGuild.ts`.
  Only the waiting-room host can change winning points (1–100, default 15);
  keep the chosen target on replay and finish with equal turns.
  Run `npm test` for changes to the game.
- **Dino Run must replay the same everywhere.** The server recomputes each
  score from the seed and jump ticks, so `convex/lib/dinoRun.ts` can't use
  `Math.random`, `Math.sin` and the like, or anything outside the run.
- **Bowling's physics must also match everywhere.** The server works out each
  throw and the screen replays it, so `convex/lib/bowling.ts` sticks to plain
  arithmetic and `Math.sqrt`, `abs`, `min` and `max`.
  Keep lane dimensions, spin grip and roll timing shared by the server and screen.
- **Finished matches write history.** Call `recordResults` (or `recordResult`
  per player when there's more than win, draw or loss) from `convex/history.ts` with a row in the game's own history table. See
  "Match history" in CONTEXT.md.
- **Colors come from CSS variables** in `src/app/globals.css`. Support light
  and dark.
- **Motion uses the shared classes** in `globals.css` (`anim-*`), which
  respect reduced motion. Don't add a motion library.
- **Music lives in `src/lib/music.ts`** and shares the sound effects'
  AudioContext. Keep it synthesized too.
- **Sound goes through `play()`** in `src/lib/sound.ts`, which respects the
  mute toggle. Don't add audio files.
- **Mobile first.** Check every screen at 375px wide.
- **Base UI, not Radix.** No `asChild`; style links with `buttonVariants`.
- Client hooks that read the URL (`useParams`, `useSearchParams`) must sit
  inside `<Suspense>` because `cacheComponents` is on.
- Next keeps a page's client state between visits, so always reset busy
  flags after async work.

### Checks

Run `npx tsc --noEmit && npm run lint && npm run build` before pushing, and
`npx convex dev --once` after changing anything in `convex/`. Chain them with
`&&` so a failure stops the push.
If the local Convex check is blocked only by missing deployment credentials or OAuth environment variables, report that limitation and proceed with an explicitly requested push so Vercel can validate using its configured environment.
