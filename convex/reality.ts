import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError, v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query, type QueryCtx } from "./_generated/server";
import { TICKS_PER_SECOND, replay, scoreOf } from "./lib/dinoRun";
import { PAD_TIMEOUT_MS } from "./lib/reality";
import { isRoomCode, newRoomCode } from "./lib/rooms";
import { recordScore } from "./history";
import { vRealityGame } from "./schema";
import { displayName } from "./users";

const realityCatalog = { slug: "reality", name: "Reality", historyTable: "realityHistory" } as const;

/** How much faster than real time a run may look, to allow for clock jitter. */
const CLOCK_SLACK_MS = 2000;
/** A connection description is a couple of kilobytes; anything far bigger isn't one. */
const MAX_SDP_LENGTH = 20_000;

const vSignal = v.object({ id: v.string(), sdp: v.string() });

async function requireUser(ctx: QueryCtx) {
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

async function roomByCode(ctx: QueryCtx, code: string) {
  const room = await findRoom(ctx, code);
  if (room === null) throw new ConvexError("No game with that code.");
  return room;
}

/** The room, for its creator's screen only. */
async function roomForScreen(ctx: QueryCtx, code: string) {
  const userId = await requireUser(ctx);
  const room = await roomByCode(ctx, code);
  if (room.hostId !== userId) throw new ConvexError("Only the player who made the room can run it.");
  return room;
}

/** The room and its phone, if the caller is still that phone. */
async function roomForPad(ctx: QueryCtx, code: string, padId: string) {
  const userId = await requireUser(ctx);
  const room = await roomByCode(ctx, code);
  if (room.pad?.id !== padId || room.pad.userId !== userId) return null;
  return { room, pad: room.pad };
}

function checkSignal(signal: { sdp: string }) {
  if (signal.sdp.length > MAX_SDP_LENGTH) throw new ConvexError("That connection request is too long.");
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

/**
 * Makes this phone the room's controller. The same account can always switch
 * phones; someone else has to wait until the current phone is gone.
 */
export const pair = mutation({
  args: { code: v.string(), padId: v.string() },
  returns: v.null(),
  handler: async (ctx, { code, padId }) => {
    const userId = await requireUser(ctx);
    const room = await roomByCode(ctx, code);
    const { pad } = room;
    if (pad && pad.userId !== userId && Date.now() - pad.seenAt < PAD_TIMEOUT_MS) {
      throw new ConvexError(`${await displayName(ctx, pad.userId)}'s phone is already the controller.`);
    }
    await ctx.db.patch(room._id, { pad: { id: padId, userId, seenAt: Date.now(), jumps: 0 } });
    return null;
  },
});

/** The phone gives up the controller. */
export const unpair = mutation({
  args: { code: v.string(), padId: v.string() },
  returns: v.null(),
  handler: async (ctx, { code, padId }) => {
    const found = await roomForPad(ctx, code, padId);
    if (found) await ctx.db.patch(found.room._id, { pad: undefined });
    return null;
  },
});

/** The phone says it's still there, every few seconds. */
export const beat = mutation({
  args: { code: v.string(), padId: v.string() },
  returns: v.null(),
  handler: async (ctx, { code, padId }) => {
    const found = await roomForPad(ctx, code, padId);
    if (found) await ctx.db.patch(found.room._id, { pad: { ...found.pad, seenAt: Date.now() } });
    return null;
  },
});

/** A jump sent through the server, for when the phone can't reach the screen directly. */
export const jump = mutation({
  args: { code: v.string(), padId: v.string() },
  returns: v.null(),
  handler: async (ctx, { code, padId }) => {
    const found = await roomForPad(ctx, code, padId);
    if (found) {
      await ctx.db.patch(found.room._id, {
        pad: { ...found.pad, seenAt: Date.now(), jumps: found.pad.jumps + 1 },
      });
    }
    return null;
  },
});

/** The phone asks for a direct connection to the screen. */
export const offer = mutation({
  args: { code: v.string(), padId: v.string(), offer: vSignal },
  returns: v.null(),
  handler: async (ctx, { code, padId, offer }) => {
    checkSignal(offer);
    const found = await roomForPad(ctx, code, padId);
    if (found) await ctx.db.patch(found.room._id, { pad: { ...found.pad, offer, answer: undefined } });
    return null;
  },
});

// --- The screen ----------------------------------------------------------------

/** The screen accepts the phone's direct connection. */
export const answer = mutation({
  args: { code: v.string(), answer: vSignal },
  returns: v.null(),
  handler: async (ctx, { code, answer }) => {
    checkSignal(answer);
    const room = await roomForScreen(ctx, code);
    // The phone may have made a newer offer, or another tab already answered.
    if (!room.pad || room.pad.offer?.id !== answer.id || room.pad.answer) return null;
    await ctx.db.patch(room._id, { pad: { ...room.pad, answer } });
    return null;
  },
});

/** The first jump of a run, so the phone knows it's on. */
export const begin = mutation({
  args: { code: v.string(), run: v.number() },
  returns: v.null(),
  handler: async (ctx, { code, run }) => {
    const room = await roomForScreen(ctx, code);
    if (room.run === run) await ctx.db.patch(room._id, { phase: "running" });
    return null;
  },
});

/**
 * Ends a run. The browser sends when the player jumped, never a score: the
 * server replays the run from its own seed to work that out.
 */
export const finish = mutation({
  args: {
    code: v.string(),
    run: v.number(),
    jumpTicks: v.array(v.number()),
    ticks: v.number(),
    byPhone: v.boolean(),
  },
  returns: v.null(),
  handler: async (ctx, { code, run, jumpTicks, ticks, byPhone }) => {
    const room = await roomForScreen(ctx, code);
    // Already finished, maybe from another tab showing the same room.
    if (room.run !== run) return null;

    const now = Date.now();
    const durationMs = (ticks / TICKS_PER_SECOND) * 1000;
    const played = replay(room.seed, jumpTicks, ticks);
    if (played === null || durationMs > now - room.seedAt + CLOCK_SLACK_MS) {
      throw new ConvexError("That run doesn't add up, so it wasn't saved.");
    }

    // Whoever held the phone played the run.
    const playerId = byPhone && room.pad ? room.pad.userId : room.hostId;
    const score = scoreOf(played);
    // Running straight into the first cactus isn't worth a line in the history.
    const counts = played.cleared > 0;
    const newBest = counts && score > (await bestScore(ctx, playerId, room.game));
    await ctx.db.patch(room._id, {
      phase: "over",
      run: room.run + 1,
      seed: newSeed(),
      seedAt: now,
      last: { score, newBest, playerId },
    });
    if (!counts) return null;
    const detailId = await ctx.db.insert("realityHistory", {
      roomId: room._id,
      game: room.game,
      userId: playerId,
      score,
      newBest,
      jumps: played.jumps,
      durationMs,
      byPhone,
    });
    await recordScore(ctx, realityCatalog, detailId, playerId);
    return null;
  },
});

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
      phase: v.union(v.literal("ready"), v.literal("running"), v.literal("over")),
      run: v.number(),
      seed: v.union(v.number(), v.null()),
      last: v.union(v.object({ score: v.number(), newBest: v.boolean(), name: v.string() }), v.null()),
      // Best score of whoever is playing: the phone's player, or the host.
      best: v.number(),
      pad: v.union(
        v.object({
          id: v.string(),
          name: v.string(),
          seenAt: v.number(),
          jumps: v.number(),
          offer: v.union(vSignal, v.null()),
          answer: v.union(vSignal, v.null()),
        }),
        v.null(),
      ),
    }),
  ),
  handler: async (ctx, { code }) => {
    const userId = await requireUser(ctx);
    const room = await findRoom(ctx, code);
    if (room === null) return null;
    const { pad, last } = room;
    const isHost = room.hostId === userId;
    return {
      code: room.code,
      game: room.game,
      isHost,
      hostName: await displayName(ctx, room.hostId),
      phase: room.phase,
      run: room.run,
      seed: isHost ? room.seed : null,
      last: last ? { score: last.score, newBest: last.newBest, name: await displayName(ctx, last.playerId) } : null,
      best: await bestScore(ctx, pad?.userId ?? room.hostId, room.game),
      pad: pad
        ? {
            id: pad.id,
            name: await displayName(ctx, pad.userId),
            seenAt: pad.seenAt,
            jumps: pad.jumps,
            offer: isHost ? (pad.offer ?? null) : null,
            answer: pad.userId === userId ? (pad.answer ?? null) : null,
          }
        : null,
    };
  },
});
