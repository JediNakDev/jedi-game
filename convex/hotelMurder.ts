import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation, mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { recordResult } from "./history";
import {
  actionFor,
  clearChoices,
  dawn,
  deal,
  defaultSetup,
  MAX_PLAYERS,
  MAX_SECONDS,
  MIN_SECONDS,
  nextCall,
  ready,
  setupError,
  takeAction,
  vote,
  vSetup,
  won,
} from "./lib/hotelMurder";
import { populate, resolveVillage, villageView } from "./lib/werewolf";
import { games } from "./lib/party";
import { newRoomCode } from "./lib/rooms";

type Hotel = Doc<"hotels"> & { party?: Extract<Doc<"hotels">["party"], { kind: "werewolf" }> };

// Keep archived codes reserved, but never serve their rooms or run their timers.
function playable(hotel: Doc<"hotels"> | null): hotel is Hotel {
  return !!hotel && (!hotel.party || hotel.party.kind === "werewolf");
}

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

// A pre-update game has no board markers. Keep its seats and turn counter, and
// return it to check-in rather than exposing old keys under the new rules.
function restoreLobby(hotel: Hotel) {
  if (!hotel.party && !hotel.marks && (hotel.phase === "day" || hotel.phase === "night")) {
    hotel.phase = "waiting";
    hotel.players = [];
    hotel.news = [];
    hotel.day = 0;
    delete hotel.deadline;
  }
}

async function access(ctx: QueryCtx, code: string, hostOnly = false) {
  const id = await user(ctx);
  const hotel = await findHotel(ctx, code);
  if (!playable(hotel)) throw new ConvexError("Check the code on the host screen.");
  restoreLobby(hotel);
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
  return villageView(party, names, seat, phase === "night");
}

export const create = mutation({
  args: { game: v.optional(v.union(v.literal("werewolf"), v.literal("hotel-murder"))) },
  handler: async (ctx, { game }) => {
    const hostId = await user(ctx);
    let code = newRoomCode();
    while (await findHotel(ctx, code)) code = newRoomCode();
    await ctx.db.insert("hotels", {
      code,
      hostId,
      phase: "waiting",
      party: game === "werewolf" ? { kind: game, players: [] } : undefined,
      nightSeconds: game === "werewolf" ? 45 : 20,
      daySeconds: 120,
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
    if (!playable(hotel)) return null;
    restoreLobby(hotel);
    const { seats, players, phase, turn, day, deadline, news, ending, nightSeconds, daySeconds } = hotel;
    // A screen never supplies a phone token, even if the host also plays.
    const seat = seats.findIndex((s) => s.userId === id && s.token === token);
    const me = players[seat];
    const setup = hotel.setup ?? defaultSetup(seats.length);
    const marks = hotel.marks ?? [];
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
      setup,
      customSetup: !!hotel.setup,
      marks,
      duskSeconds: hotel.duskSeconds ?? 30,
      // No public night progress or role names. A count could reveal who just acted.
      submitted:
        !hotel.party && phase === "night"
          ? 0
          : (hotel.party?.players ?? players).filter((p) => p.choice !== undefined).length,
      me: me
        ? {
            role: me.role,
            room: me.room,
            out: me.out,
            clues: me.clues,
            action: actionFor(players, seat, phase, hotel.call, setup.floors, marks),
            won: ending ? won(me.role, ending) : undefined,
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
  args: {
    code: v.string(),
    nightSeconds: v.number(),
    daySeconds: v.number(),
    duskSeconds: v.optional(v.number()),
    setup: v.optional(v.union(vSetup, v.null())),
  },
  handler: async (ctx, { code, nightSeconds, daySeconds, duskSeconds, setup }) => {
    const { hotel } = await access(ctx, code, true);
    waiting(hotel);
    for (const n of [nightSeconds, daySeconds, duskSeconds ?? 30]) {
      if (!Number.isInteger(n) || n < MIN_SECONDS || n > MAX_SECONDS)
        throw new ConvexError(`Choose ${MIN_SECONDS} to ${MAX_SECONDS} whole seconds.`);
    }
    if (setup) {
      if (hotel.party) throw new ConvexError("Only Hotel Murder uses room settings.");
      const error = setupError(setup, Math.max(hotel.seats.length, games["hotel-murder"].min));
      if (error) throw new ConvexError(error);
    }
    await ctx.db.patch(hotel._id, {
      nightSeconds,
      daySeconds,
      duskSeconds: duskSeconds ?? hotel.duskSeconds,
      setup: setup === undefined ? hotel.setup : (setup ?? undefined),
    });
  },
});

// Turn numbers keep increasing across replays, invalidating old taps and timers.
async function begin(
  ctx: MutationCtx,
  hotel: Hotel,
  phase: "night" | "day" | "dusk",
  day: number,
  call?: Hotel["call"],
) {
  const turn = hotel.turn + 1;
  const seconds =
    phase === "night" ? hotel.nightSeconds : phase === "dusk" ? (hotel.duskSeconds ?? 30) : hotel.daySeconds;
  const deadline = Date.now() + 1000 * seconds;
  await ctx.db.patch(hotel._id, {
    phase,
    turn,
    deadline,
    day,
    call,
    marks: hotel.marks,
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
    if (hotel.party) {
      hotel.party = populate(count);
      return await begin(ctx, hotel, "night", 1);
    }
    const setup = hotel.setup ?? defaultSetup(count);
    const error = setupError(setup, count);
    if (error) throw new ConvexError(error);
    const { players, marks } = deal(
      hotel.seats.map((s) => s.name),
      setup,
    );
    hotel.players = players;
    hotel.marks = marks;
    await begin(ctx, hotel, "day", 1);
  },
});

async function advance(ctx: MutationCtx, hotel: Hotel) {
  const night = hotel.phase === "night";
  const { players, day, party, seats } = hotel;
  if (party) {
    const names = seats.map((s) => s.name);
    hotel.news.unshift(resolveVillage(party, names, night, day));
    if (!party.winner) return await begin(ctx, hotel, night ? "day" : "night", night ? day : day + 1);
    await ctx.db.patch(hotel._id, { phase: "finished", deadline: undefined, party, news: hotel.news });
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
    return;
  }
  if (!hotel.marks) return;
  if (hotel.phase === "day") {
    clearChoices(players);
    return await begin(ctx, hotel, "dusk", day);
  }
  if (night) {
    const call = nextCall(players, hotel.call);
    if (call) return await begin(ctx, hotel, "night", day, call);
  }
  const { news, ending } = night ? dawn(players, hotel.marks) : vote(players, hotel.marks, day);
  hotel.news.unshift(`${night ? "Morning" : "Dusk"} ${night ? day + 1 : day} · ${news}`);
  if (!ending) {
    if (night) return await begin(ctx, hotel, "day", day + 1);
    return await begin(ctx, hotel, "night", day, nextCall(players));
  }
  await ctx.db.patch(hotel._id, {
    phase: "finished",
    ending,
    deadline: undefined,
    call: undefined,
    marks: hotel.marks,
    players,
    news: hotel.news,
  });
  const murderer = players.find((p) => p.role === "Murderer")!.name;
  for (const [i, { role, room }] of players.entries()) {
    const detail = await ctx.db.insert("hotelHistory", {
      gameId: hotel._id,
      role,
      room,
      days: day,
      murderer,
    });
    await recordResult(ctx, catalog, detail, hotel.seats[i].userId, won(role, ending) ? "win" : "loss");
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
      if (!player || player.out) throw new ConvexError("Only active players can act.");
      if (player.choice !== undefined) throw new ConvexError("Already locked in.");
      if (!partyView(hotel, seat)?.private?.options.some((o) => o.target === target))
        throw new ConvexError("Choose an available target.");
      player.choice = target;
      if (people.every((p) => p.out || p.choice !== undefined)) await advance(ctx, hotel);
      else await ctx.db.patch(hotel._id, { party: hotel.party });
      return;
    }
    const me = hotel.players[seat];
    if (!me || me.out) throw new ConvexError("Only active players can act.");
    if (me.choice !== undefined) throw new ConvexError("Already locked in.");
    const { phase, call, players, marks } = hotel;
    if (!marks || phase === "waiting" || phase === "finished") throw new ConvexError("That turn has ended.");
    const floors = (hotel.setup ?? defaultSetup(players.length)).floors;
    if (!actionFor(players, seat, phase, call, floors, marks)?.options.includes(target))
      throw new ConvexError("Choose an available target.");
    me.choice = target;
    if (phase === "night") takeAction(players, seat, target, floors, marks, hotel.day);
    if (ready(players, phase, call)) await advance(ctx, hotel);
    else await ctx.db.patch(hotel._id, { players: hotel.players });
  },
});

export const timeout = internalMutation({
  args: { id: v.id("hotels"), turn: v.number() },
  handler: async (ctx, { id, turn }) => {
    const hotel = await ctx.db.get(id);
    if (playable(hotel) && hotel.turn === turn && hotel.deadline && Date.now() >= hotel.deadline)
      await advance(ctx, hotel);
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
      marks: undefined,
      call: undefined,
    });
  },
});
