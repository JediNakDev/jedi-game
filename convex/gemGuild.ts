import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation, mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { recordResult } from "./history";
import { DEFAULT_WINNING_POINTS, MAX_WINNING_POINTS, MIN_WINNING_POINTS, MAX_PLAYERS, MIN_PLAYERS, openTable, pointsOf, removePlayer, skipTurn, takeTurn, winners, type Action, type TableState } from "./lib/gemGuild";
import { MAX_NAME_LENGTH } from "./lib/names";
import { newRoomCode } from "./lib/rooms";

type Game = Doc<"gemGuildGames">;
const catalog = { slug: "gem-guild", name: "Gem Guild", historyTable: "gemGuildHistory" } as const;

async function user(ctx: QueryCtx) {
  const id = await getAuthUserId(ctx);
  if (!id) throw new ConvexError("Sign in to play.");
  return id as Id<"users">;
}
function findGame(ctx: QueryCtx, code: string) {
  return ctx.db.query("gemGuildGames").withIndex("by_code", (q) => q.eq("code", code)).unique();
}
async function access(ctx: QueryCtx, code: string, hostOnly = false) {
  const id = await user(ctx);
  const game = await findGame(ctx, code);
  if (!game) throw new ConvexError("Check the code on the host screen.");
  if (hostOnly && game.hostId !== id) throw new ConvexError("Only the host can do that.");
  return { game, id };
}
function seatOf(game: Game, id: Id<"users">, token?: string) {
  return game.seats.findIndex((s) => s.userId === id && s.token === token);
}
async function schedule(ctx: MutationCtx, game: Game, turn: number) {
  if (game.turnLimit <= 0) return;
  const deadline = Date.now() + game.turnLimit * 1000;
  await ctx.db.patch(game._id, { deadline });
  await ctx.scheduler.runAt(deadline, internal.gemGuild.timeUp, { gameId: game._id, turn });
}
async function finish(ctx: MutationCtx, game: Game, state: TableState) {
  if (game.historyWritten) { await ctx.db.patch(game._id, { phase: "finished", state, deadline: undefined }); return; }
  const winSeats = winners(state);
  await ctx.db.patch(game._id, { phase: "finished", state, deadline: undefined, historyWritten: true });
  for (let i = 0; i < state.players.length; i++) {
    const detail = await ctx.db.insert("gemGuildHistory", {
      gameId: game._id, userId: game.seats[i].userId, points: pointsOf(state.players[i]),
      cardCount: state.players[i].cards.length, rounds: state.rounds,
    });
    const result = winSeats.length === 1 ? (winSeats[0] === i ? "win" : "loss") : winSeats.includes(i) ? "draw" : "loss";
    await recordResult(ctx, catalog, detail, game.seats[i].userId, result);
  }
}
/** Saves a new table and moves to the next turn, or ends the game. */
async function commit(ctx: MutationCtx, game: Game, state: TableState, seat: number) {
  const turn = game.turn + 1;
  state.lastMove = `${game.seats[seat].name} ${state.lastMove}`;
  await ctx.db.patch(game._id, { state, turn, deadline: undefined });
  if (state.finished) await finish(ctx, game, state);
  else await schedule(ctx, game, turn);
}

export const create = mutation({
  args: {},
  handler: async (ctx) => {
    const hostId = await user(ctx);
    let code = newRoomCode();
    while (await findGame(ctx, code)) code = newRoomCode();
    await ctx.db.insert("gemGuildGames", { code, hostId, phase: "waiting", turnLimit: 0, turn: 0, seats: [], historyWritten: false });
    return code;
  },
});

export const get = query({
  args: { code: v.string(), token: v.optional(v.string()) },
  handler: async (ctx, { code, token }) => {
    const id = await user(ctx);
    const game = await findGame(ctx, code);
    if (!game) return null;
    const seat = seatOf(game, id, token);
    const state = game.state;
    return {
      code, phase: game.phase, isHost: game.hostId === id, seat, turn: game.turn,
      turnLimit: game.turnLimit, winningPoints: game.winningPoints ?? DEFAULT_WINNING_POINTS, deadline: game.deadline ?? null,
      roster: game.seats.map((s, i) => ({
        name: s.name, reservedCount: state?.players[i]?.reserved.length ?? 0,
        points: state ? pointsOf(state.players[i]) : 0,
      })),
      state: state ? {
        supply: state.supply, rows: state.rows, patrons: state.patrons,
        deckCounts: state.decks.map((d) => d.length), current: state.current,
        winners: state.finished ? winners(state) : [], finished: state.finished, endAt: state.endAt, lastMove: state.lastMove, rounds: state.rounds,
        players: state.players.map((p, i) => ({
          name: game.seats[i]?.name ?? "", tokens: p.tokens, cards: p.cards, patrons: p.patrons,
          left: p.left ?? false, reservedCount: p.reserved.length,
          points: pointsOf(p),
        })),
      } : null,
      me: seat >= 0 && state ? { reserved: state.players[seat].reserved } : null,
    };
  },
});

export const join = mutation({
  args: { code: v.string(), token: v.string(), name: v.string() },
  handler: async (ctx, { code, token, name }) => {
    const { game, id } = await access(ctx, code);
    if (game.phase !== "waiting") throw new ConvexError("The game has already started.");
    name = name.trim();
    if (!name || name.length > MAX_NAME_LENGTH) throw new ConvexError(`Enter a name up to ${MAX_NAME_LENGTH} characters.`);
    if (token.length < 24 || token.length > 80) throw new ConvexError("Reload this page to join.");
    if (game.seats.some((s) => s.userId === id)) throw new ConvexError("Already joined. Use your original phone or a different account.");
    if (game.seats.length >= MAX_PLAYERS) throw new ConvexError("This room is full.");
    if (game.seats.some((s) => s.name.toLowerCase() === name.toLowerCase())) throw new ConvexError("That name is taken. Pick another.");
    await ctx.db.patch(game._id, { seats: [...game.seats, { userId: id, name, token }] });
  },
});

export const leave = mutation({
  args: { code: v.string(), name: v.string() },
  handler: async (ctx, { code, name }) => {
    const { game, id } = await access(ctx, code);
    const idx = game.seats.findIndex((s) => s.name === name);
    if (idx < 0 || (game.seats[idx].userId !== id && game.hostId !== id)) throw new ConvexError("Only the host can remove a player.");
    const seats = game.seats.filter((_, i) => i !== idx);
    if (game.phase === "waiting") { await ctx.db.patch(game._id, { seats }); return; }
    if (game.phase !== "playing" || !game.state) throw new ConvexError("The game is over.");
    const { current } = game.state;
    const result = removePlayer(game.state, idx);
    if ("error" in result) throw new ConvexError(result.error);
    if (result.finished || idx === current) return await commit(ctx, game, result, idx);
    // Someone else is mid-turn: their turn number and clock carry on.
    await ctx.db.patch(game._id, { state: { ...result, lastMove: `${name} ${result.lastMove}` } });
  },
});

export const settings = mutation({
  args: { code: v.string(), turnLimit: v.number(), winningPoints: v.optional(v.number()) },
  handler: async (ctx, { code, turnLimit, winningPoints }) => {
    const { game } = await access(ctx, code, true);
    if (game.phase !== "waiting") throw new ConvexError("The game has already started.");
    if (![0, 60, 120].includes(turnLimit)) throw new ConvexError("Choose no limit, 60 or 120 seconds.");
    if (winningPoints !== undefined && (!Number.isInteger(winningPoints) || winningPoints < MIN_WINNING_POINTS || winningPoints > MAX_WINNING_POINTS)) {
      throw new ConvexError(`Choose a whole number from ${MIN_WINNING_POINTS} to ${MAX_WINNING_POINTS} for winning points.`);
    }
    await ctx.db.patch(game._id, { turnLimit, winningPoints: winningPoints ?? game.winningPoints ?? DEFAULT_WINNING_POINTS });
  },
});

/** Seats whose players didn't leave during the last game. */
const stillIn = (game: Game) => game.seats.filter((_, i) => !game.state?.players[i]?.left);

/** After a game, opens the room again so people can join or leave. */
export const reopen = mutation({
  args: { code: v.string() },
  handler: async (ctx, { code }) => {
    const { game } = await access(ctx, code, true);
    if (game.phase !== "finished") throw new ConvexError("Finish this game first.");
    await ctx.db.patch(game._id, { phase: "waiting", seats: stillIn(game), state: undefined });
  },
});

export const start = mutation({
  args: { code: v.string() },
  handler: async (ctx, { code }) => {
    const { game } = await access(ctx, code, true);
    if (game.phase === "playing") throw new ConvexError("The game has already started.");
    if (game.seats.length < MIN_PLAYERS || game.seats.length > MAX_PLAYERS) throw new ConvexError(`Check in ${MIN_PLAYERS} to ${MAX_PLAYERS} players.`);
    const seats = stillIn(game);
    if (seats.length < 2) throw new ConvexError("Go back to the lobby so someone else can join.");
    const state = openTable(seats.length, Math.floor(Math.random() * seats.length), Math.random);
    const turn = game.turn + 1;
    await ctx.db.patch(game._id, { phase: "playing", seats, state, turn, deadline: undefined, historyWritten: false });
    await schedule(ctx, { ...game, turn }, turn);
  },
});

export const act = mutation({
  args: { code: v.string(), token: v.string(), turn: v.number(), action: v.any() },
  handler: async (ctx, { code, token, turn, action }) => {
    const { game, id } = await access(ctx, code);
    if (game.phase !== "playing" || !game.state) throw new ConvexError("The game is not playing.");
    if (turn !== game.turn) throw new ConvexError("That turn has ended.");
    if (game.deadline && Date.now() >= game.deadline) throw new ConvexError("That turn has ended.");
    if (seatOf(game, id, token) < 0) throw new ConvexError("Use your own phone to act.");
    if (game.state.current !== seatOf(game, id, token)) throw new ConvexError("It is not your turn.");
    const result = takeTurn(game.state, action as Action, game.winningPoints ?? DEFAULT_WINNING_POINTS);
    if ("error" in result) throw new ConvexError(result.error);
    await commit(ctx, game, result, game.state.current);
  },
});

export const skip = mutation({
  args: { code: v.string(), turn: v.number() },
  handler: async (ctx, { code, turn }) => {
    const { game } = await access(ctx, code, true);
    if (turn !== game.turn) throw new ConvexError("That turn has ended.");
    if (game.phase !== "playing" || !game.state) throw new ConvexError("The game is not playing.");
    await commit(ctx, game, skipTurn(game.state), game.state.current);
  },
});

export const timeUp = internalMutation({
  args: { gameId: v.id("gemGuildGames"), turn: v.number() },
  handler: async (ctx, { gameId, turn }) => {
    const game = await ctx.db.get(gameId);
    if (!game || game.phase !== "playing" || !game.state || game.turn !== turn || !game.deadline || Date.now() < game.deadline) return;
    await commit(ctx, game, skipTurn(game.state), game.state.current);
  },
});
