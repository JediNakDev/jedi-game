import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation, mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { recordResult } from "./history";
import { canVisit, deal, MAX_PLAYERS, MAX_SECONDS, MIN_SECONDS, resolve } from "./lib/hotelMurder";
import { populate, resolveVillage, villageView } from "./lib/werewolf";
import { seatCourt, resolveCourt, courtView } from "./lib/velvetCoup";
import { games } from "./lib/party";
import { newRoomCode } from "./lib/rooms";

type Hotel = Doc<"hotels">;
const catalog = { slug: "hotel-murder", name: "Hotel Murder", historyTable: "hotelHistory" } as const;

async function user(ctx: QueryCtx) {
  const id = await getAuthUserId(ctx);
  if (!id) throw new ConvexError("Sign in to play.");
  return id as Id<"users">;
}

function findHotel(ctx: QueryCtx, code: string) {
  return ctx.db
    .query("hotels")
    .withIndex("by_code", (q) => q.eq("code", code))
    .unique();
}

async function access(ctx: QueryCtx, code: string, hostOnly = false) {
  const id = await user(ctx);
  const hotel = await findHotel(ctx, code);
  if (!hotel) throw new ConvexError("Check the code on the host screen.");
  if (hostOnly && hotel.hostId !== id) throw new ConvexError("Only the host can do that.");
  return { hotel, id };
}

function waiting(hotel: Hotel) {
  if (hotel.phase !== "waiting") throw new ConvexError("The game has already started.");
}

function partyView(hotel: Hotel, seat: number) {
  const { party, phase, seats } = hotel;
  if (!party || phase === "waiting") return null;
  const names = seats.map((s) => s.name);
  return party.kind === "werewolf"
    ? villageView(party, names, seat, phase === "night")
    : courtView(party, names, seat, phase === "night");
}

export const create = mutation({
  args: { game: v.optional(v.union(v.literal("werewolf"), v.literal("velvet-coup"), v.literal("hotel-murder"))) },
  handler: async (ctx, { game }) => {
    const hostId = await user(ctx);
    let code = newRoomCode();
    while (await findHotel(ctx, code)) code = newRoomCode();
    await ctx.db.insert("hotels", {
      code,
      hostId,
      phase: "waiting",
      party: game && game !== "hotel-murder" ? { kind: game, players: [] } : undefined,
      nightSeconds: game === "velvet-coup" ? 30 : 45,
      daySeconds: game === "velvet-coup" ? 45 : 120,
      turn: 0,
      day: 0,
      seats: [],
      players: [],
      news: [],
    });
    return code;
  },
});

export const get = query({
  args: { code: v.string(), token: v.optional(v.string()) },
  handler: async (ctx, { code, token }) => {
    const id = await user(ctx);
    const hotel = await findHotel(ctx, code);
    if (!hotel) return null;
    const { seats, players, phase, turn, day, deadline, news, ending, nightSeconds, daySeconds } = hotel;
    // A screen never supplies a phone token, even if the host also plays.
    const seat = seats.findIndex((s) => s.userId === id && s.token === token);
    const me = players[seat];
    return {
      code,
      phase,
      turn,
      day,
      deadline,
      news,
      ending,
      nightSeconds,
      daySeconds,
      game: hotel.party?.kind ?? ("hotel-murder" as const),
      party: partyView(hotel, seat),
      isHost: hotel.hostId === id,
      seat,
      roster: seats.map(({ name }, i) => ({
        name,
        out: players[i]?.out ?? false,
        reveal: ending ? { room: players[i].room, role: players[i].role } : null,
      })),
      // Keep past room numbers separate from the roster until the reveal.
      checkedOut: players.filter((p) => p.out).map((p) => p.room).sort((a, b) => a - b),
      rooms: players
        .filter((p) => !p.out)
        .map((p) => p.room)
        .sort((a, b) => a - b),
      submitted: (hotel.party?.players ?? players).filter((p) => p.choice !== undefined).length,
      me: me
        ? {
            role: me.role,
            room: me.room,
            out: me.out,
            clues: me.clues,
            lastGuard: me.lastGuard,
            choice: me.choice,
          }
        : null,
    };
  },
});

export const join = mutation({
  args: { code: v.string(), token: v.string(), name: v.string() },
  handler: async (ctx, { code, token, name }) => {
    const { hotel, id } = await access(ctx, code);
    waiting(hotel);
    const { seats } = hotel;
    name = name.trim();
    if (!name || name.length > 18) throw new ConvexError("Enter a name up to 18 characters.");
    if (token.length < 24 || token.length > 80) throw new ConvexError("Reload this page to join.");
    if (seats.some((s) => s.userId === id))
      throw new ConvexError("Already checked in. Use your original phone or a different account.");
    if (seats.length >= MAX_PLAYERS) throw new ConvexError("This room is full.");
    if (seats.some((s) => s.name.toLowerCase() === name.toLowerCase()))
      throw new ConvexError("That name is taken. Pick another.");
    await ctx.db.patch(hotel._id, { seats: [...seats, { userId: id, name, token }] });
  },
});

export const leave = mutation({
  args: { code: v.string(), name: v.string() },
  handler: async (ctx, { code, name }) => {
    const { hotel, id } = await access(ctx, code);
    waiting(hotel);
    const seat = hotel.seats.find((s) => s.name === name);
    if (!seat || (seat.userId !== id && hotel.hostId !== id))
      throw new ConvexError("Only the host can remove a player.");
    await ctx.db.patch(hotel._id, { seats: hotel.seats.filter((s) => s !== seat) });
  },
});

export const settings = mutation({
  args: { code: v.string(), nightSeconds: v.number(), daySeconds: v.number() },
  handler: async (ctx, { code, nightSeconds, daySeconds }) => {
    const { hotel } = await access(ctx, code, true);
    waiting(hotel);
    for (const n of [nightSeconds, daySeconds]) {
      if (!Number.isInteger(n) || n < MIN_SECONDS || n > MAX_SECONDS)
        throw new ConvexError(`Choose ${MIN_SECONDS} to ${MAX_SECONDS} whole seconds.`);
    }
    await ctx.db.patch(hotel._id, { nightSeconds, daySeconds });
  },
});

// Turn numbers keep increasing across replays, invalidating old taps and timers.
async function begin(ctx: MutationCtx, hotel: Hotel, phase: "night" | "day", day: number) {
  const turn = hotel.turn + 1;
  const deadline = Date.now() + 1000 * (phase === "night" ? hotel.nightSeconds : hotel.daySeconds);
  await ctx.db.patch(hotel._id, {
    phase,
    turn,
    deadline,
    day,
    players: hotel.players,
    party: hotel.party,
    news: hotel.news,
  });
  await ctx.scheduler.runAt(deadline, internal.hotelMurder.timeout, { id: hotel._id, turn });
}

export const start = mutation({
  args: { code: v.string() },
  handler: async (ctx, { code }) => {
    const { hotel } = await access(ctx, code, true);
    waiting(hotel);
    const min = games[hotel.party?.kind ?? "hotel-murder"].min;
    const count = hotel.seats.length;
    if (count < min) throw new ConvexError(`Check in at least ${min} players.`);
    if (hotel.party) hotel.party = hotel.party.kind === "werewolf" ? populate(count) : seatCourt(count);
    else
      hotel.players = deal(count).map((card, i) => ({
        ...card,
        name: hotel.seats[i].name,
        out: false,
        clues: [],
      }));
    await begin(ctx, hotel, "night", 1);
  },
});

async function advance(ctx: MutationCtx, hotel: Hotel) {
  const night = hotel.phase === "night";
  const { players, day, party, seats } = hotel;
  if (party) {
    const names = seats.map((s) => s.name);
    hotel.news.unshift(
      party.kind === "werewolf"
        ? resolveVillage(party, names, night, day)
        : resolveCourt(party, names, night, day),
    );
    if (!(party.kind === "werewolf" ? party.winner : party.winners))
      return await begin(ctx, hotel, night ? "day" : "night", night ? day : day + 1);
    await ctx.db.patch(hotel._id, { phase: "finished", deadline: undefined, party, news: hotel.news });
    if (party.kind === "werewolf") {
      const wolves = names.filter((_, i) => party.players[i].role === "Wolf");
      for (const [i, { role }] of party.players.entries()) {
        const detail = await ctx.db.insert("werewolfHistory", { gameId: hotel._id, role, nights: day, wolves });
        const won = (role === "Wolf") === (party.winner === "Pack");
        await recordResult(
          ctx,
          { slug: party.kind, name: games[party.kind].title, historyTable: "werewolfHistory" },
          detail,
          seats[i].userId,
          party.winner === "Draw" ? "draw" : won ? "win" : "loss",
        );
      }
    } else {
      const winners = party.winners!.map((i) => names[i]);
      for (const [i, { score }] of party.players.entries()) {
        const detail = await ctx.db.insert("velvetHistory", { gameId: hotel._id, score, winners });
        await recordResult(
          ctx,
          { slug: party.kind, name: games[party.kind].title, historyTable: "velvetHistory" },
          detail,
          seats[i].userId,
          !party.winners!.includes(i) ? "loss" : winners.length > 1 ? "draw" : "win",
        );
      }
    }
    return;
  }
  const { news, ending } = resolve(players, night, day);
  hotel.news.unshift(news);
  if (!ending) return await begin(ctx, hotel, night ? "day" : "night", night ? day : day + 1);

  await ctx.db.patch(hotel._id, { phase: "finished", ending, deadline: undefined, players, news: hotel.news });
  const murderer = players.find((p) => p.role === "Murderer")!.name;
  for (const [i, { role, room }] of players.entries()) {
    const detail = await ctx.db.insert("hotelHistory", { gameId: hotel._id, role, room, days: day, murderer });
    const won = (role === "Murderer") === (ending !== "caught");
    await recordResult(ctx, catalog, detail, hotel.seats[i].userId, won ? "win" : "loss");
  }
}

export const act = mutation({
  args: { code: v.string(), token: v.string(), turn: v.number(), target: v.number() },
  handler: async (ctx, { code, token, turn, target }) => {
    const { hotel, id } = await access(ctx, code);
    if (turn !== hotel.turn || !hotel.deadline || Date.now() >= hotel.deadline)
      throw new ConvexError("That turn has ended.");
    const seat = hotel.seats.findIndex((s) => s.userId === id && s.token === token);
    if (hotel.party) {
      const people = hotel.party.players;
      const player = people[seat];
      if (!player || ("out" in player && player.out)) throw new ConvexError("Only active players can act.");
      if (player.choice !== undefined) throw new ConvexError("Already locked in.");
      if (!partyView(hotel, seat)?.private?.options.some((o) => o.target === target))
        throw new ConvexError("Choose an available target.");
      player.choice = target;
      if (people.every((p) => ("out" in p && p.out) || p.choice !== undefined)) await advance(ctx, hotel);
      else await ctx.db.patch(hotel._id, { party: hotel.party });
      return;
    }
    const me = hotel.players[seat];
    if (!me || me.out) throw new ConvexError("Only active players can act.");
    if (me.choice !== undefined) throw new ConvexError("Already locked in.");
    const valid =
      hotel.phase === "night"
        ? hotel.players.some((p) => !p.out && p.room === target) &&
          canVisit(me.role, me.room, target, me.lastGuard)
        : Number.isInteger(target) && target !== seat && hotel.players[target]?.out === false;
    if (!valid) throw new ConvexError("Choose an available target.");
    me.choice = target;
    if (hotel.players.every((p) => p.out || p.choice !== undefined)) await advance(ctx, hotel);
    else await ctx.db.patch(hotel._id, { players: hotel.players });
  },
});

export const timeout = internalMutation({
  args: { id: v.id("hotels"), turn: v.number() },
  handler: async (ctx, { id, turn }) => {
    const hotel = await ctx.db.get(id);
    if (hotel?.turn === turn && hotel.deadline && Date.now() >= hotel.deadline) await advance(ctx, hotel);
  },
});

export const reopen = mutation({
  args: { code: v.string() },
  handler: async (ctx, { code }) => {
    const { hotel } = await access(ctx, code, true);
    if (hotel.phase !== "finished") throw new ConvexError("Finish this game first.");
    await ctx.db.patch(hotel._id, {
      phase: "waiting",
      party: hotel.party ? { kind: hotel.party.kind, players: [] } : undefined,
      players: [],
      day: 0,
      news: [],
      ending: undefined,
    });
  },
});
