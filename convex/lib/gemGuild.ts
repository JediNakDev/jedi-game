export const GEM_NAMES = ["pearl", "lapis", "jade", "garnet", "amethyst"] as const;
export const GOLD = 5;
export const DEFAULT_WINNING_POINTS = 15;
export const MIN_WINNING_POINTS = 1;
export const MAX_WINNING_POINTS = 100;
export type Design = { name: string; level: number; points: number; pattern: number[] };
export const DESIGNS: Design[] = [
  { name: "Riverbed", level: 1, points: 0, pattern: [0, 1, 1, 1, 0] },
  { name: "Pack Mule", level: 1, points: 0, pattern: [0, 2, 0, 1, 0] },
  { name: "Market Stall", level: 1, points: 0, pattern: [1, 0, 2, 0, 1] },
  { name: "Lamp Shop", level: 1, points: 0, pattern: [0, 0, 1, 2, 1] },
  { name: "Toolmaker", level: 1, points: 0, pattern: [0, 0, 0, 0, 3] },
  { name: "Ferry Landing", level: 1, points: 0, pattern: [0, 2, 2, 0, 0] },
  { name: "Tavern", level: 1, points: 1, pattern: [0, 2, 0, 0, 3] },
  { name: "Assay Office", level: 1, points: 1, pattern: [1, 1, 1, 1, 1] },
  { name: "Cutting Bench", level: 2, points: 1, pattern: [0, 3, 2, 0, 2] },
  { name: "Trade Fair", level: 2, points: 1, pattern: [1, 2, 0, 3, 1] },
  { name: "Canal Barge", level: 2, points: 2, pattern: [2, 0, 0, 5, 1] },
  { name: "Spice Road", level: 2, points: 2, pattern: [0, 1, 5, 0, 2] },
  { name: "Coach House", level: 2, points: 2, pattern: [4, 0, 3, 1, 0] },
  { name: "Caravan Inn", level: 2, points: 3, pattern: [0, 4, 0, 3, 3] },
  { name: "Guildhall", level: 3, points: 3, pattern: [1, 3, 3, 3, 1] },
  { name: "Merchant Fleet", level: 3, points: 4, pattern: [0, 4, 3, 0, 4] },
  { name: "Jewel Exchange", level: 3, points: 4, pattern: [3, 0, 6, 3, 0] },
  { name: "Cathedral Works", level: 3, points: 5, pattern: [5, 2, 3, 5, 0] },
];
export const PATRONS: { name: string; need: number[] }[] = [
  { name: "The Harbourmaster", need: [4, 3, 0, 0, 0] },
  { name: "The Botanist", need: [0, 4, 3, 0, 0] },
  { name: "The Vintner", need: [0, 0, 4, 3, 0] },
  { name: "The Duchess", need: [0, 0, 0, 4, 3] },
  { name: "The Abbess", need: [3, 0, 0, 0, 4] },
  { name: "The Clockmaker", need: [3, 2, 2, 0, 0] },
  { name: "The Cartographer", need: [0, 3, 2, 2, 0] },
  { name: "The Apothecary", need: [0, 0, 3, 2, 2] },
  { name: "The Playwright", need: [2, 0, 0, 3, 2] },
  { name: "The Banker", need: [2, 2, 0, 0, 3] },
];
export const designOf = (id: number) => DESIGNS[Math.floor(id / 5)];
export const bonusOf = (id: number) => id % 5;
export const levelOf = (id: number) => designOf(id).level;
export function costOf(id: number): number[] {
  const d = designOf(id); const b = bonusOf(id);
  const c: number[] = [];
  for (let m = 0; m < 5; m++) c.push(d.pattern[(m - b + 5) % 5]);
  return c;
}
export function priceFor(id: number, bonuses: number[]): number[] {
  const c = costOf(id).map((n, i) => Math.max(0, n - (bonuses[i] ?? 0)));
  return [...c, 0];
}
export function bonuses(cards: number[]): number[] {
  const b = [0, 0, 0, 0, 0];
  for (const id of cards) b[bonusOf(id)]++;
  return b;
}
export function pointsOf(p: { cards: number[]; patrons: number[] }): number {
  return p.cards.reduce((s, id) => s + designOf(id).points, 0) + 3 * p.patrons.length;
}
export type PlayerState = { tokens: number[]; cards: number[]; reserved: number[]; patrons: number[]; turns: number; misses: number; left?: boolean };
export type TableState = {
  supply: number[]; rows: number[][]; decks: number[][]; patrons: number[];
  players: PlayerState[]; current: number; finished: boolean; endAt: number | null;
  lastMove: string; rounds: number;
};
export type Action =
  | { kind: "take"; gems: number[]; returns?: number[]; patron?: number }
  | { kind: "buy"; card: number; source: "table" | "reserve"; patron?: number }
  | { kind: "reserve"; source: "table"; card: number; returns?: number[]; patron?: number }
  | { kind: "reserve"; source: "deck"; level: number; returns?: number[]; patron?: number }
  | { kind: "pass"; patron?: number };
export type Result = TableState | { error: string };
const isInt = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n);
const err = (error: string): Result => ({ error });
function shuffle<T>(arr: T[], random: () => number): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 5;
/**
 * Tokens per gem and gold for each player count. Five players get one more of
 * each gem and one more gold, so the extra seat doesn't starve the supply.
 */
export function supplyFor(playerCount: number): number[] {
  const per = { 2: 4, 3: 5, 4: 7, 5: 8 }[playerCount];
  if (per === undefined) throw new Error(`Player count must be ${MIN_PLAYERS} to ${MAX_PLAYERS}.`);
  const gold = playerCount === 5 ? 6 : 5;
  return [per, per, per, per, per, gold];
}
export function openTable(playerCount: number, firstSeat: number, random: () => number): TableState {
  if (!isInt(playerCount)) throw new Error(`Player count must be ${MIN_PLAYERS} to ${MAX_PLAYERS}.`);
  const supply = supplyFor(playerCount);
  if (!isInt(firstSeat) || firstSeat < 0 || firstSeat >= playerCount) throw new Error("First seat out of range.");
  const rows: number[][] = [[], [], []];
  const decks: number[][] = [[], [], []];
  for (let level = 1; level <= 3; level++) {
    const ids = DESIGNS.map((d, i) => d.level === level ? i : -1).filter((x) => x >= 0).flatMap((i) => [0, 1, 2, 3, 4].map((b) => i * 5 + b));
    const deck = shuffle(ids, random);
    rows[level - 1] = deck.splice(0, 4);
    decks[level - 1] = deck;
  }
  const patrons = shuffle(PATRONS.map((_, i) => i), random).slice(0, playerCount + 1);
  return {
    supply, rows, decks, patrons,
    players: Array.from({ length: playerCount }, () => ({ tokens: [0, 0, 0, 0, 0, 0], cards: [], reserved: [], patrons: [], turns: 0, misses: 0 })),
    current: firstSeat, finished: false, endAt: null, lastMove: "", rounds: 0,
  };
}
export function winners(state: TableState): number[] {
  const pts = state.players.map((p) => p.left ? -1 : pointsOf(p));
  const max = Math.max(...pts);
  const cand = state.players.map((_, i) => i).filter((i) => pts[i] === max);
  const fewest = Math.min(...cand.map((i) => state.players[i].cards.length));
  return cand.filter((i) => state.players[i].cards.length === fewest);
}
/** Patrons still on the table whose needs these cards meet. */
export function qualifying(patrons: number[], cards: number[]): number[] {
  const b = bonuses(cards);
  return patrons.filter((p) => PATRONS[p].need.every((n, i) => b[i] >= n));
}
function canAfford(tokens: number[], cost: number[]): boolean {
  let goldNeed = 0;
  for (let i = 0; i < 5; i++) if (tokens[i] < cost[i]) goldNeed += cost[i] - tokens[i];
  return tokens[5] >= goldNeed;
}
function pay(tokens: number[], cost: number[]): number[] {
  const t = [...tokens]; let goldNeed = 0;
  for (let i = 0; i < 5; i++) { const use = Math.min(t[i], cost[i]); t[i] -= use; if (cost[i] > use) goldNeed += cost[i] - use; }
  t[5] -= goldNeed; return t;
}
function anyActionPossible(state: TableState, seat: number): boolean {
  const p = state.players[seat];
  if (state.supply.slice(0, 5).some((n) => n > 0)) return true;
  if (state.supply[5] > 0 && p.reserved.length < 3) return true;
  if (p.reserved.length < 3 && (state.rows.flat().length > 0 || state.decks.some((d) => d.length > 0))) return true;
  const b = bonuses(p.cards);
  if (state.rows.flat().some((id) => canAfford(p.tokens, priceFor(id, b)))) return true;
  if (p.reserved.some((id) => canAfford(p.tokens, priceFor(id, b)))) return true;
  return false;
}
/** The next card takes the same place, so the rest of the row stays put. */
function dealOver(state: TableState, row: number, card: number) {
  state.rows[row].splice(state.rows[row].indexOf(card), 1, ...state.decks[row].splice(0, 1));
}
/** Passes play on, or ends the game once everyone still in has had as many turns as whoever reached the target. */
function advance(state: TableState) {
  const active = state.players.filter((p) => !p.left);
  state.rounds = Math.max(...active.map((p) => p.turns));
  if (active.length < 2 || (state.endAt !== null && active.every((p) => p.turns >= state.endAt!)) || active.every((p) => p.misses >= 2)) {
    state.finished = true;
    return;
  }
  do state.current = (state.current + 1) % state.players.length; while (state.players[state.current].left);
}
export function takeTurn(state: TableState, action: Action, winningPoints = DEFAULT_WINNING_POINTS): Result {
  if (state.finished) return err("The game is finished.");
  if (!action || typeof action !== "object" || typeof (action as Record<string, unknown>).kind !== "string") return err("Choose an action.");
  const seat = state.current;
  const next: TableState = JSON.parse(JSON.stringify(state));
  const np = next.players[seat];
  let move = "";
  const validateReturns = (gains: number[]): Result | null => {
    const returns = (action as Record<string, unknown>).returns ?? [0, 0, 0, 0, 0, 0];
    if (!Array.isArray(returns) || returns.length !== 6 || returns.some((n) => !isInt(n) || n < 0)) return err("Returns must be six whole numbers.");
    const after = np.tokens.map((n, i) => n + gains[i] - returns[i]);
    if (after.some((n) => n < 0)) return err("You cannot return tokens you do not hold.");
    const extra = Math.max(0, np.tokens.reduce((a, b) => a + b, 0) + gains.reduce((a, b) => a + b, 0) - 10);
    if (returns.reduce((a, b) => a + b, 0) !== extra) return err(extra ? `Return exactly ${extra} to hold ten tokens.` : "You do not need to return tokens.");
    for (let i = 0; i < 6; i++) next.supply[i] += returns[i];
    np.tokens = after; return null;
  };
  if (action.kind === "take") {
    if (!Array.isArray(action.gems) || action.gems.length === 0 || action.gems.some((g) => !isInt(g) || g < 0 || g > 4)) return err("Pick gems 0 to 4.");
    const distinct = [...new Set(action.gems)];
    const available = next.supply.slice(0, 5).filter((n) => n > 0).length;
    if (action.gems.length === 2 && distinct.length === 1) {
      if (next.supply[action.gems[0]] < 4) return err("Take two of a gem only when at least four are left.");
    } else if (distinct.length !== action.gems.length || distinct.length !== Math.min(3, available)) {
      return err(available >= 3 ? "Take three different gems, or two of one gem." : "Take one of each gem that is left.");
    }
    if (action.gems.some((g) => next.supply[g] <= 0)) return err("That gem is out of supply.");
    const gains = [0, 0, 0, 0, 0, 0];
    for (const g of action.gems) { next.supply[g]--; gains[g]++; }
    const bad = validateReturns(gains); if (bad) return bad;
    move = `took ${action.gems.map((g) => GEM_NAMES[g]).join(", ")}`;
  } else if (action.kind === "buy") {
    if (!isInt(action.card) || action.card < 0 || action.card >= 90) return err("Choose a card.");
    if (action.source !== "table" && action.source !== "reserve") return err("Choose a source.");
    const b = bonuses(np.cards);
    const cost = priceFor(action.card, b);
    if (!canAfford(np.tokens, cost)) return err("You cannot afford that card.");
    if (action.source === "table") {
      const li = next.rows.findIndex((r) => r.includes(action.card));
      if (li < 0) return err("That card is not on the table.");
      dealOver(next, li, action.card);
    } else {
      if (!np.reserved.includes(action.card)) return err("That card is not in your reserve.");
      np.reserved = np.reserved.filter((id) => id !== action.card);
    }
    const paid = pay(np.tokens, cost);
    for (let i = 0; i < 6; i++) next.supply[i] += np.tokens[i] - paid[i];
    np.tokens = paid;
    np.cards.push(action.card);
    move = `bought ${designOf(action.card).name}`;
  } else if (action.kind === "reserve") {
    if (np.reserved.length >= 3) return err("You already reserve three cards.");
    const gains = [0, 0, 0, 0, 0, 0];
    if (action.source === "table") {
      if (!isInt(action.card) || action.card < 0 || action.card >= 90) return err("Choose a card.");
      const li = next.rows.findIndex((r) => r.includes(action.card));
      if (li < 0) return err("That card is not on the table.");
      dealOver(next, li, action.card);
      np.reserved.push(action.card);
      move = `reserved ${designOf(action.card).name}`;
    } else if (action.source === "deck") {
      if (!isInt(action.level) || action.level < 1 || action.level > 3) return err("Choose a deck level.");
      if (!next.decks[action.level - 1].length) return err("That deck is empty.");
      np.reserved.push(next.decks[action.level - 1].shift()!);
      move = `reserved a level ${action.level} card from the deck`;
    } else return err("Choose a source.");
    if (next.supply[5] > 0) { next.supply[5]--; gains[5]++; }
    const bad = validateReturns(gains); if (bad) return bad;
  } else if (action.kind === "pass") {
    if (anyActionPossible(state, seat)) return err("You still have a move. Passing is only allowed when no action is possible.");
    move = "passed";
  } else return err("Choose an action.");
  // Patron
  const qual = qualifying(next.patrons, np.cards);
  const patron: unknown = (action as Record<string, unknown>).patron;
  if (qual.length === 0) {
    if (patron !== undefined) return err("No patron qualifies.");
  } else if (qual.length === 1) {
    if (patron !== undefined && (!isInt(patron) || patron !== qual[0])) return err("Choose a qualifying patron.");
    next.patrons = next.patrons.filter((x) => x !== qual[0]); np.patrons.push(qual[0]);
  } else {
    if (!isInt(patron) || !qual.includes(patron as number)) return err("Choose a patron.");
    next.patrons = next.patrons.filter((x) => x !== patron as number); np.patrons.push(patron as number);
  }
  np.turns++; np.misses = 0;
  next.lastMove = move;
  if (next.endAt === null && pointsOf(np) >= winningPoints) next.endAt = np.turns;
  advance(next);
  return next;
}
/** A missed turn still counts as one, so the last round can end. */
export function skipTurn(state: TableState): TableState {
  const next: TableState = JSON.parse(JSON.stringify(state));
  if (next.finished) return next;
  next.players[next.current].turns++;
  next.players[next.current].misses++;
  next.lastMove = "missed a turn";
  advance(next);
  return next;
}
/** Takes a player out for good. Their seat stays, their tokens go back and their turns are passed over. */
export function removePlayer(state: TableState, seat: number): Result {
  if (state.finished) return err("The game is finished.");
  if (!isInt(seat) || !state.players[seat] || state.players[seat].left) return err("No such player.");
  const next: TableState = JSON.parse(JSON.stringify(state));
  const p = next.players[seat];
  p.left = true;
  p.tokens.forEach((n, g) => { next.supply[g] += n; });
  p.tokens = [0, 0, 0, 0, 0, 0];
  next.lastMove = "left the game";
  const active = next.players.filter((x) => !x.left);
  const roundOver = next.endAt !== null && active.every((x) => x.turns >= next.endAt!);
  if (seat === next.current || active.length < 2 || roundOver) advance(next);
  return next;
}
