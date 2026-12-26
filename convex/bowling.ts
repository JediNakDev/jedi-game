import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation, mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { MAX_AIM, MAX_STAND, SHOW_MS, countPins, playThrow, rackBefore, scoreSheet } from "./lib/bowling";
import { PAD_TIMEOUT_MS } from "./lib/reality";
import { finishRound, myPad, padsIn, requireUser, roomByCode, roomForScreen } from "./reality";
import { vPlayerColor } from "./schema";
import { displayName } from "./users";

// Bowling in a Reality room. Everyone bowls at once, each on their own lane.
// Phones send their throws straight here, and the server works out the pins.

/** How early a throw may arrive before the last one has played out, for uneven connections. */
const EARLY_MS = 700;
/** How far a throw strays from the aim, in inches: a little always, more when it's hard. */
const STRAY = 1.2;
const HARD_STRAY = 2.4;

const downsOf = (lane: Doc<"bowlingLanes">) => lane.throws.map((t) => t.down);
const clamp = (n: number, min: number, max: number) => (Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : 0);

async function lanesIn(ctx: QueryCtx, roomId: Id<"realityRooms">) {
  const lanes = await ctx.db
    .query("bowlingLanes")
    .withIndex("by_room_pad", (q) => q.eq("roomId", roomId))
    .collect();
  return lanes.sort((a, b) => a._creationTime - b._creationTime);
}

async function bowlingRoom(ctx: QueryCtx, code: string) {
  const room = await roomByCode(ctx, code);
  if (room.game !== "bowling") throw new ConvexError("This room is for another game.");
  return room;
}

/** The caller's lane: their phone's, or with no phone, the one the screen's keyboard plays. */
async function myLane(ctx: QueryCtx, code: string, padId: string | undefined) {
  const room = await bowlingRoom(ctx, code);
  if (padId === undefined) await roomForScreen(ctx, code);
  else if ((await myPad(ctx, code, padId)) === null) return null;
  if (room.phase !== "running") return null;
  const lane = await ctx.db
    .query("bowlingLanes")
    .withIndex("by_room_pad", (q) => q.eq("roomId", room._id).eq("padId", padId))
    .unique();
  return lane && { room, lane };
}

/** Starts a game with every phone in the room, or on the screen's keyboard if there are none. */
export const start = mutation({
  args: { code: v.string(), padId: v.optional(v.string()) },
  returns: v.null(),
  handler: async (ctx, { code, padId }) => {
    const room = await bowlingRoom(ctx, code);
    if (padId === undefined) await roomForScreen(ctx, code);
    else if ((await myPad(ctx, code, padId)) === null) throw new ConvexError("Join the room to start a game.");
    // Two players can press start at the same moment.
    if (room.phase === "running") return null;

    const now = Date.now();
    for (const lane of await lanesIn(ctx, room._id)) await ctx.db.delete(lane._id);
    const fresh = { roomId: room._id, stand: 0, aim: 0, throws: [], busyUntil: now };
    const pads = (await padsIn(ctx, room._id)).filter((pad) => now - pad.seenAt < PAD_TIMEOUT_MS);
    for (const pad of pads) {
      await ctx.db.insert("bowlingLanes", { ...fresh, padId: pad.padId, userId: pad.userId, color: pad.color });
    }
    if (pads.length === 0) await ctx.db.insert("bowlingLanes", { ...fresh, userId: room.hostId, color: "purple" });
    await ctx.db.patch(room._id, { phase: "running", results: [] });
    return null;
  },
});

/** Moves the player and their aim, so the screen can show it. */
export const setAim = mutation({
  args: { code: v.string(), padId: v.optional(v.string()), stand: v.number(), aim: v.number() },
  returns: v.null(),
  handler: async (ctx, { code, padId, stand, aim }) => {
    const mine = await myLane(ctx, code, padId);
    if (!mine) return null;
    await ctx.db.patch(mine.lane._id, {
      stand: clamp(stand, -MAX_STAND, MAX_STAND),
      aim: clamp(aim, -MAX_AIM, MAX_AIM),
    });
    return null;
  },
});

/** Throws the ball. `ball` is which throw this is, so a repeated request can't throw twice. */
export const roll = mutation({
  args: {
    code: v.string(),
    padId: v.optional(v.string()),
    ball: v.number(),
    stand: v.number(),
    aim: v.number(),
    speed: v.number(),
    spin: v.number(),
  },
  returns: v.null(),
  handler: async (ctx, { code, padId, ball, ...sent }) => {
    const mine = await myLane(ctx, code, padId);
    if (!mine) throw new ConvexError("This game is over.");
    const { room, lane } = mine;
    const now = Date.now();
    if (ball !== lane.throws.length || scoreSheet(downsOf(lane)).done) return null;
    if (now < lane.busyUntil - EARLY_MS) throw new ConvexError("Wait for the pins.");

    const stand = clamp(sent.stand, -MAX_STAND, MAX_STAND);
    const aim = clamp(sent.aim, -MAX_AIM, MAX_AIM);
    const speed = clamp(sent.speed, 0, 1);
    const stray = (Math.random() + Math.random() - 1) * (STRAY + HARD_STRAY * speed);
    const thrown = { stand, aim: aim + stray, speed, spin: clamp(sent.spin, -1, 1) };
    const rack = rackBefore(lane.throws, lane.throws.length);
    const { left, ms } = playThrow(thrown, rack);
    const throws = [...lane.throws, { ...thrown, left, down: countPins(rack) - countPins(left) }];
    await ctx.db.patch(lane._id, { stand, aim, throws, busyUntil: now + ms + SHOW_MS });

    // The last ball ends the game, once everyone has watched it.
    if (scoreSheet(throws.map((t) => t.down)).done) {
      await ctx.scheduler.runAfter(ms + SHOW_MS, internal.bowling.settle, { roomId: room._id, run: room.run });
    }
    return null;
  },
});

/** Ends the game if nobody still here has balls left to throw. Only finished games get a place. */
async function endGame(ctx: MutationCtx, room: Doc<"realityRooms">, force: boolean) {
  if (room.phase !== "running") return;
  const now = Date.now();
  const lanes = (await lanesIn(ctx, room._id)).map((lane) => ({ lane, sheet: scoreSheet(downsOf(lane)) }));
  if (!force) {
    const pads = await padsIn(ctx, room._id);
    const here = (padId: string | undefined) =>
      padId === undefined || pads.some((pad) => pad.padId === padId && now - pad.seenAt < PAD_TIMEOUT_MS);
    // Someone else's last ball may still be rolling. It brings its own check.
    if (lanes.some(({ lane, sheet }) => (sheet.done ? lane.busyUntil > now + EARLY_MS : here(lane.padId)))) return;
  }
  const finished = lanes.filter(({ sheet }) => sheet.done);
  if (finished.length === 0) {
    for (const { lane } of lanes) await ctx.db.delete(lane._id);
    await ctx.db.patch(room._id, { phase: "ready", run: room.run + 1, results: [] });
    return;
  }
  await finishRound(
    ctx,
    room,
    finished.map(({ lane, sheet }) => ({
      padId: lane.padId,
      userId: lane.userId,
      score: sheet.score,
      rank: sheet.score,
      counts: sheet.score > 0,
      durationMs: lane.busyUntil - lane._creationTime,
      detail: { strikes: sheet.strikes, spares: sheet.spares },
    })),
  );
}

export const settle = internalMutation({
  args: { roomId: v.id("realityRooms"), run: v.number() },
  returns: v.null(),
  handler: async (ctx, { roomId, run }) => {
    const room = await ctx.db.get(roomId);
    if (room && room.run === run) await endGame(ctx, room, false);
    return null;
  },
});

/** The screen ends the game: by force from its button, or because the players still bowling have left. */
export const end = mutation({
  args: { code: v.string(), run: v.number(), force: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { code, run, force }) => {
    await bowlingRoom(ctx, code);
    const room = await roomForScreen(ctx, code);
    if (room.run === run) await endGame(ctx, room, force);
    return null;
  },
});

/** The game being bowled, or the last one, in the order the players joined. */
export const lanes = query({
  args: { code: v.string() },
  returns: v.array(
    v.object({
      id: v.id("bowlingLanes"),
      padId: v.union(v.string(), v.null()),
      name: v.string(),
      color: vPlayerColor,
      stand: v.number(),
      aim: v.number(),
      throws: v.array(
        v.object({
          stand: v.number(),
          aim: v.number(),
          speed: v.number(),
          spin: v.number(),
          left: v.number(),
          down: v.number(),
        }),
      ),
    }),
  ),
  handler: async (ctx, { code }) => {
    await requireUser(ctx);
    const room = await bowlingRoom(ctx, code);
    return await Promise.all(
      (await lanesIn(ctx, room._id)).map(async (lane) => ({
        id: lane._id,
        padId: lane.padId ?? null,
        name: await displayName(ctx, lane.userId),
        color: lane.color,
        stand: lane.stand,
        aim: lane.aim,
        throws: lane.throws,
      })),
    );
  },
});
