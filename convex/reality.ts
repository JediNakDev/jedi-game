import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError, v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { TICKS_PER_SECOND, replay, scoreOf } from "./lib/dinoRun";
import { MAX_PLAYERS, PAD_TIMEOUT_MS } from "./lib/reality";
import { isRoomCode, newRoomCode } from "./lib/rooms";
import { recordResult } from "./history";
import { vPlayerColor, vPadState, vRealityGame } from "./schema";
import { displayName } from "./users";

const realityCatalog = { slug: "reality", name: "Reality", historyTable: "realityHistory" } as const;

/** How much faster than real time a run may look, to allow for clock jitter. */
const CLOCK_SLACK_MS = 2000;
/** A connection description is a couple of kilobytes; anything far bigger isn't one. */
const MAX_SDP_LENGTH = 20_000;

const vSignal = v.object({ id: v.string(), sdp: v.string() });

export async function requireUser(ctx: QueryCtx) {
  const userId = await getAuthUserId(ctx);
  if (userId === null) throw new ConvexError("Sign in to play.");
  return userId as Id<"users">;
}

async function findRoom(ctx: QueryCtx, code: string) {
  return await ctx.db
    .query("realityRooms")
    .withIndex("by_code", (q) => q.eq("code", code.toUpperCase()))
    .unique();
}

export async function roomByCode(ctx: QueryCtx, code: string) {
  const room = await findRoom(ctx, code);
  if (room === null) throw new ConvexError("No game with that code.");
  return room;
}

/** The room, for its creator's screen only. */
export async function roomForScreen(ctx: QueryCtx, code: string) {
  const userId = await requireUser(ctx);
  const room = await roomByCode(ctx, code);
  if (room.hostId !== userId) throw new ConvexError("Only the player who made the room can run it.");
  return room;
}

async function findPad(ctx: QueryCtx, roomId: Id<"realityRooms">, padId: string) {
  return await ctx.db
    .query("realityPads")
    .withIndex("by_room_pad", (q) => q.eq("roomId", roomId).eq("padId", padId))
    .unique();
}

export async function padsIn(ctx: QueryCtx, roomId: Id<"realityRooms">) {
  return await ctx.db
    .query("realityPads")
    .withIndex("by_room", (q) => q.eq("roomId", roomId))
    .collect();
}

/** The caller's own phone in the room, or null if it's no longer paired. */
export async function myPad(ctx: QueryCtx, code: string, padId: string) {
  const userId = await requireUser(ctx);
  const room = await roomByCode(ctx, code);
  const pad = await findPad(ctx, room._id, padId);
  return pad?.userId === userId ? pad : null;
}

function checkSignal(signal: { sdp: string }) {
  if (signal.sdp.length > MAX_SDP_LENGTH) throw new ConvexError("That connection request is too long.");
}

const MAX_DINOS = MAX_PLAYERS["dino-run"];

/** The room, for a screen playing Dino Run. Bowling rooms have their own rules, in bowling.ts. */
async function roomForDino(ctx: QueryCtx, code: string) {
  const room = await roomForScreen(ctx, code);
  if (room.game !== "dino-run") throw new ConvexError("This room is for another game.");
  return room;
}

const newSeed = () => Math.floor(Math.random() * 2 ** 31);

async function bestScore(ctx: QueryCtx, userId: Id<"users">, game: Doc<"realityRooms">["game"]) {
  const best = await ctx.db
    .query("realityHistory")
    .withIndex("by_user_game_score", (q) => q.eq("userId", userId).eq("game", game))
    .order("desc")
    .first();
  return best?.score ?? 0;
}

/** Makes a room. Like the other games, the browser can suggest its code. */
export const create = mutation({
  args: { code: v.optional(v.string()), game: vRealityGame },
  returns: v.string(),
  handler: async (ctx, args) => {
    const hostId = await requireUser(ctx);
    let code = args.code ?? newRoomCode();
    while (!isRoomCode(code) || (await findRoom(ctx, code)) !== null) code = newRoomCode();
    await ctx.db.insert("realityRooms", {
      code,
      game: args.game,
      hostId,
      phase: "ready",
      run: 1,
      seed: newSeed(),
      seedAt: Date.now(),
    });
    return code;
  },
});

// --- The phone ---------------------------------------------------------------

/** Pairs a phone with the room as a player. Phones that have gone quiet lose their place. */
export const pair = mutation({
  args: { code: v.string(), padId: v.string(), color: vPlayerColor },
  returns: v.null(),
  handler: async (ctx, { code, padId, color }) => {
    const userId = await requireUser(ctx);
    const room = await roomByCode(ctx, code);
    const now = Date.now();
    const others: Doc<"realityPads">[] = [];
    let mine: Doc<"realityPads"> | null = null;
    for (const pad of await padsIn(ctx, room._id)) {
      if (pad.padId === padId) mine = pad;
      else if (now - pad.seenAt < PAD_TIMEOUT_MS) others.push(pad);
      else await ctx.db.delete(pad._id);
    }
    if (mine && mine.userId !== userId) throw new ConvexError("Couldn't pair this phone. Reload the page and try again.");
    if (others.length >= MAX_PLAYERS[room.game]) {
      throw new ConvexError(`This screen already has ${MAX_PLAYERS[room.game]} players. If someone just left, try again in a few seconds.`);
    }
    const rival = others.find((pad) => pad.color === color);
    if (rival) throw new ConvexError(`${await displayName(ctx, rival.userId)} already has that color. Pick another.`);

    if (mine) {
      // The same phone after a reload: back in its place, with a fresh connection.
      await ctx.db.patch(mine._id, { color, seenAt: now, offer: undefined, answer: undefined });
    } else {
      await ctx.db.insert("realityPads", {
        roomId: room._id,
        padId,
        userId,
        color,
        state: "idle",
        wins: 0,
        seenAt: now,
        jumps: 0,
      });
    }
    return null;
  },
});

/** The phone leaves the room. */
export const unpair = mutation({
  args: { code: v.string(), padId: v.string() },
  returns: v.null(),
  handler: async (ctx, { code, padId }) => {
    const pad = await myPad(ctx, code, padId);
    if (pad) await ctx.db.delete(pad._id);
    return null;
  },
});

/** The phone says it's still there, every few seconds. */
export const beat = mutation({
  args: { code: v.string(), padId: v.string() },
  returns: v.null(),
  handler: async (ctx, { code, padId }) => {
    const pad = await myPad(ctx, code, padId);
    if (pad) await ctx.db.patch(pad._id, { seenAt: Date.now() });
    return null;
  },
});

/** A jump sent through the server, for when the phone can't reach the screen directly. */
export const jump = mutation({
  args: { code: v.string(), padId: v.string() },
  returns: v.null(),
  handler: async (ctx, { code, padId }) => {
    const pad = await myPad(ctx, code, padId);
    if (pad) await ctx.db.patch(pad._id, { seenAt: Date.now(), jumps: pad.jumps + 1 });
    return null;
  },
});

/** The phone asks for a direct connection to the screen. */
export const offer = mutation({
  args: { code: v.string(), padId: v.string(), offer: vSignal },
  returns: v.null(),
  handler: async (ctx, { code, padId, offer }) => {
    checkSignal(offer);
    const pad = await myPad(ctx, code, padId);
    if (pad) await ctx.db.patch(pad._id, { offer, answer: undefined });
    return null;
  },
});

// --- The screen ----------------------------------------------------------------

/** The screen accepts a phone's direct connection. */
export const answer = mutation({
  args: { code: v.string(), padId: v.string(), answer: vSignal },
  returns: v.null(),
  handler: async (ctx, { code, padId, answer }) => {
    checkSignal(answer);
    const room = await roomForScreen(ctx, code);
    const pad = await findPad(ctx, room._id, padId);
    // The phone may have made a newer offer, or another tab already answered.
    if (!pad || pad.offer?.id !== answer.id || pad.answer) return null;
    await ctx.db.patch(pad._id, { answer });
    return null;
  },
});

/** Tells a phone where it stands: set for the next round, or out of this one. */
export const setPadState = mutation({
  args: { code: v.string(), padId: v.string(), state: v.union(v.literal("ready"), v.literal("out")) },
  returns: v.null(),
  handler: async (ctx, { code, padId, state }) => {
    const room = await roomForScreen(ctx, code);
    const pad = await findPad(ctx, room._id, padId);
    if (pad) await ctx.db.patch(pad._id, { state });
    return null;
  },
});

async function setAllIdle(ctx: MutationCtx, roomId: Id<"realityRooms">) {
  for (const pad of await padsIn(ctx, roomId)) await ctx.db.patch(pad._id, { state: "idle" });
}

/** A freshly opened screen has no round going, whatever the room says. */
export const abandon = mutation({
  args: { code: v.string() },
  returns: v.null(),
  handler: async (ctx, { code }) => {
    const room = await roomForScreen(ctx, code);
    if (room.phase === "running") await ctx.db.patch(room._id, { phase: "ready" });
    await setAllIdle(ctx, room._id);
    return null;
  },
});

/** Starts a round with these phones, or none for the keyboard. */
export const begin = mutation({
  args: { code: v.string(), run: v.number(), padIds: v.array(v.string()) },
  returns: v.null(),
  handler: async (ctx, { code, run, padIds }) => {
    const room = await roomForDino(ctx, code);
    if (room.run !== run) return null;
    if (padIds.length > MAX_DINOS) throw new ConvexError(`Up to ${MAX_DINOS} players can run at once.`);
    const racers = [];
    for (const pad of await padsIn(ctx, room._id)) {
      const racing = padIds.includes(pad.padId);
      if (racing) racers.push({ padId: pad.padId, userId: pad.userId });
      await ctx.db.patch(pad._id, { state: racing ? "running" : "idle" });
    }
    await ctx.db.patch(room._id, { phase: "running", racers });
    return null;
  },
});

/**
 * Ends a round. The browser sends when each player jumped, never a score: the
 * server replays every run from the room's seed to work those out.
 */
export const finish = mutation({
  args: {
    code: v.string(),
    run: v.number(),
    // No padId for a run on the screen's keyboard, which is always alone.
    runs: v.array(v.object({ padId: v.optional(v.string()), jumpTicks: v.array(v.number()), ticks: v.number() })),
  },
  returns: v.null(),
  handler: async (ctx, { code, run, runs }) => {
    const room = await roomForDino(ctx, code);
    // Already finished, maybe from another tab showing the same room.
    if (room.run !== run) return null;

    const now = Date.now();
    const wrong = () => new ConvexError("That round doesn't add up, so it wasn't saved.");
    if (runs.length < 1 || runs.length > MAX_DINOS || new Set(runs.map((r) => r.padId)).size !== runs.length) {
      throw wrong();
    }
    const seats = runs.map(({ padId, jumpTicks, ticks }) => {
      const userId =
        padId !== undefined
          ? room.racers?.find((r) => r.padId === padId)?.userId
          : runs.length === 1
            ? room.hostId
            : undefined;
      const durationMs = (ticks / TICKS_PER_SECOND) * 1000;
      const played = durationMs > now - room.seedAt + CLOCK_SLACK_MS ? null : replay(room.seed, jumpTicks, ticks);
      if (userId === undefined || played === null) throw wrong();
      return {
        padId,
        userId,
        score: scoreOf(played),
        rank: played.tick,
        counts: played.cleared > 0,
        durationMs,
        detail: { jumps: played.jumps },
      };
    });
    await finishRound(ctx, room, seats);
    return null;
  },
});

type Seat = {
  padId?: string;
  userId: Id<"users">;
  score: number;
  /** Higher places first. Equal ranks tie. */
  rank: number;
  /** Whether the score is worth keeping. A round where nobody's is goes unsaved. */
  counts: boolean;
  durationMs: number;
  detail: Pick<Doc<"realityHistory">, "jumps" | "strikes" | "spares">;
};

/** Ends a room's round: places everyone, saves their history, and deals the next round. */
export async function finishRound(ctx: MutationCtx, room: Doc<"realityRooms">, seats: Seat[]) {
  const newBests = new Set<Seat>();
  if (seats.some((s) => s.counts)) {
    for (const userId of new Set(seats.map((s) => s.userId))) {
      // One account on several phones gets one line, for its best run.
      const seat = seats.filter((s) => s.userId === userId).reduce((a, b) => (b.rank > a.rank ? b : a));
      const rivals = seats.filter((s) => s.userId !== userId);
      const top = Math.max(-1, ...rivals.map((r) => r.rank));
      const newBest = seat.counts && seat.score > (await bestScore(ctx, userId, room.game));
      if (newBest) newBests.add(seat);
      const detailId = await ctx.db.insert("realityHistory", {
        roomId: room._id,
        game: room.game,
        userId,
        score: seat.score,
        newBest,
        ...seat.detail,
        durationMs: seat.durationMs,
        byPhone: seat.padId !== undefined,
        rivals: rivals.length > 0 ? rivals.map((r) => ({ userId: r.userId, score: r.score })) : undefined,
      });
      const result = rivals.length === 0 ? "played" : seat.rank > top ? "win" : seat.rank === top ? "draw" : "loss";
      await recordResult(ctx, realityCatalog, detailId, userId, result);
    }
  }

  const results = seats.map((seat) => ({
    padId: seat.padId,
    userId: seat.userId,
    score: seat.score,
    newBest: newBests.has(seat),
    place: 1 + seats.filter((s) => s.rank > seat.rank).length,
  }));
  const leaders = results.filter((r) => r.place === 1);
  if (seats.length > 1 && leaders.length === 1 && leaders[0].padId !== undefined) {
    const pad = await findPad(ctx, room._id, leaders[0].padId);
    if (pad) await ctx.db.patch(pad._id, { wins: pad.wins + 1 });
  }
  await setAllIdle(ctx, room._id);
  await ctx.db.patch(room._id, { phase: "over", run: room.run + 1, seed: newSeed(), seedAt: Date.now(), results });
}

/** The room. Handshakes only go to the device's own account: they hold network addresses. */
export const get = query({
  args: { code: v.string() },
  returns: v.union(
    v.null(),
    v.object({
      code: v.string(),
      game: vRealityGame,
      isHost: v.boolean(),
      hostName: v.string(),
      hostBest: v.number(),
      phase: v.union(v.literal("ready"), v.literal("running"), v.literal("over")),
      run: v.number(),
      seed: v.union(v.number(), v.null()),
      results: v.array(
        v.object({
          padId: v.union(v.string(), v.null()),
          score: v.number(),
          newBest: v.boolean(),
          place: v.number(),
        }),
      ),
      // In the order they joined. Some may have gone quiet since.
      pads: v.array(
        v.object({
          id: v.string(),
          name: v.string(),
          color: vPlayerColor,
          state: vPadState,
          wins: v.number(),
          best: v.number(),
          seenAt: v.number(),
          jumps: v.number(),
          offer: v.union(vSignal, v.null()),
          answer: v.union(vSignal, v.null()),
        }),
      ),
    }),
  ),
  handler: async (ctx, { code }) => {
    const userId = await requireUser(ctx);
    const room = await findRoom(ctx, code);
    if (room === null) return null;
    const isHost = room.hostId === userId;
    const pads = await padsIn(ctx, room._id);
    return {
      code: room.code,
      game: room.game,
      isHost,
      hostName: await displayName(ctx, room.hostId),
      hostBest: await bestScore(ctx, room.hostId, room.game),
      phase: room.phase,
      run: room.run,
      seed: isHost ? room.seed : null,
      results: (room.results ?? []).map((r) => ({
        padId: r.padId ?? null,
        score: r.score,
        newBest: r.newBest,
        place: r.place,
      })),
      pads: await Promise.all(
        pads.map(async (pad) => ({
          id: pad.padId,
          name: await displayName(ctx, pad.userId),
          color: pad.color,
          state: pad.state,
          wins: pad.wins,
          best: await bestScore(ctx, pad.userId, room.game),
          seenAt: pad.seenAt,
          jumps: pad.jumps,
          offer: isHost ? (pad.offer ?? null) : null,
          answer: pad.userId === userId ? (pad.answer ?? null) : null,
        })),
      ),
    };
  },
});
