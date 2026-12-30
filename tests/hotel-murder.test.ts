/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import type { Auth } from "convex/server";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api, internal } from "../convex/_generated/api";
import { hotelFloors } from "../convex/lib/hotelMurder";
import schema from "../convex/schema";

vi.mock("@convex-dev/auth/server", () => ({
  getAuthUserId: async (ctx: { auth: Auth }) => (await ctx.auth.getUserIdentity())?.subject ?? null,
}));

const modules = import.meta.glob("../convex/**/*.ts");
const game = api.hotelMurder;

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

async function lobby(count = 4, variant?: "werewolf") {
  const t = convexTest(schema, modules);
  async function account() {
    const subject = await t.run((ctx) => ctx.db.insert("users", {}));
    return t.withIdentity({ subject });
  }
  const host = await account();
  const code = await host.mutation(game.create, { game: variant });
  const phones = [];
  for (let i = 0; i < count; i++) {
    // The first player also owns the shared screen.
    const client = i === 0 ? host : await account();
    const key = { code, token: String(i).padStart(32, "0") };
    await client.mutation(game.join, { ...key, name: "Player " + i });
    phones.push({
      client,
      key,
      view: async () => (await client.query(game.get, key))!,
      act: (turn: number, target: number) => client.mutation(game.act, { ...key, turn, target }),
    });
  }
  const screen = async () => (await host.query(game.get, { code }))!;
  const start = () => host.mutation(game.start, { code });
  const advance = async (seconds: number) => {
    await vi.advanceTimersByTimeAsync(seconds * 1000 + 1);
    await t.finishInProgressScheduledFunctions();
  };
  return { t, account, host, code, phones, screen, start, advance };
}

test("host controls check-in and clocks before play", async () => {
  const { account, host, code, phones, screen, start } = await lobby(3);
  await expect(start()).rejects.toThrow("at least");
  const limits = { code, nightSeconds: 10, daySeconds: 600 };
  await expect(phones[1].client.mutation(game.settings, limits)).rejects.toThrow("host");
  await expect(phones[1].client.mutation(game.leave, { code, name: "Player 2" })).rejects.toThrow("host");
  await expect(phones[1].client.mutation(game.start, { code })).rejects.toThrow("host");
  for (const n of [0, 9, 600.1, 601, 11.5]) {
    await expect(host.mutation(game.settings, { ...limits, daySeconds: n })).rejects.toThrow("seconds");
  }
  await host.mutation(game.settings, limits);
  expect(await screen()).toMatchObject(limits);
  const extra = await account();
  const seat = { code, token: "a".repeat(32), name: "Player 3" };
  await expect(extra.mutation(game.join, { ...seat, name: "player 1" })).rejects.toThrow("taken");
  await extra.mutation(game.join, seat);
  await expect(extra.mutation(game.join, seat)).rejects.toThrow("Already");
  await start();
  await expect(host.mutation(game.settings, limits)).rejects.toThrow("already started");
  await expect(host.mutation(game.leave, { code, name: seat.name })).rejects.toThrow("already started");
});

test("the host, spectators and other phones cannot read cards or act for another player", async () => {
  const { account, code, phones, screen, start } = await lobby();
  await start();
  const publicView = await screen();
  expect(publicView.me).toBeNull();
  expect(publicView.roster).toEqual(
    phones.map((_, i) => ({ name: "Player " + i, out: false, reveal: null })),
  );
  const outsider = await account();
  for (const client of [outsider, phones[1].client]) {
    expect((await client.query(game.get, phones[0].key))?.me).toBeNull();
    await expect(client.mutation(game.act, { ...phones[0].key, turn: 1, target: 101 })).rejects.toThrow(
      "active players",
    );
  }
  const cards = await Promise.all(phones.map((p) => p.view()));
  expect(cards.map((c) => c.me!.role).sort()).toEqual(["Detective", "Doctor", "Guest", "Murderer"]);
  expect(cards.map((c) => c.me!.room).sort((a, b) => a - b)).toEqual(publicView.rooms);
  const killer = cards.find((c) => c.me!.role === "Murderer")!;
  const player = phones[killer.seat];
  await expect(player.act(1, killer.me!.room)).rejects.toThrow("available");
  await expect(player.act(1, 999)).rejects.toThrow("available");
  const target = cards.find((c) => c !== killer)!.me!.room;
  await player.act(1, target);
  await expect(player.act(1, target)).rejects.toThrow("locked");
  expect(await screen()).toEqual({ ...publicView, submitted: 1 });
  expect((await outsider.query(game.get, { code }))?.me).toBeNull();
});

test.each([4, 5, 6, 7, 9, 12])(
  "a %i-player hotel has one occupied room on each three-room floor",
  async (count) => {
    const { start, screen, phones } = await lobby(count);
    await start();
    const { rooms, checkedOut } = await screen();
    expect(rooms).toHaveLength(count);
    expect(checkedOut).toEqual([]);
    const floors = hotelFloors(count);
    expect(floors).toHaveLength(count);
    floors.forEach((floor, index) => {
      const base = 100 * (count - index);
      expect(floor).toEqual([base + 1, base + 2, base + 3]);
      expect(floor.filter((n) => rooms.includes(n))).toHaveLength(1);
    });
    const vacant = floors[0].find((n) => !rooms.includes(n))!;
    await expect(phones[0].act(1, vacant)).rejects.toThrow("available");
  },
);

test("a save, private clues, conviction, history and a replay with fresh secrets", async () => {
  const { host, code, phones, screen, start, t } = await lobby();
  await start();
  const cards = await Promise.all(phones.map((p) => p.view()));
  const killer = cards.find((c) => c.me!.role === "Murderer")!;
  const guest = cards.find((c) => c.me!.role === "Guest")!;
  for (const { me, seat } of cards) {
    await phones[seat].act(1, ["Murderer", "Doctor"].includes(me!.role) ? guest.me!.room : killer.me!.room);
  }
  expect(await screen()).toMatchObject({
    phase: "day",
    submitted: 0,
    news: [expect.stringContaining("stopped")],
  });
  for (const { me, seat } of cards) {
    const clues = (await phones[seat].view()).me!.clues;
    expect(clues.join(" ")).toContain(
      me!.role === "Detective" ? "The murderer!" : me!.role === "Guest" ? "belongs to" : "",
    );
    if (me!.role !== "Detective") expect(clues.join(" ")).not.toContain("murderer");
    await expect(phones[seat].act(2, seat)).rejects.toThrow("available");
    await phones[seat].act(2, seat === killer.seat ? guest.seat : killer.seat);
  }
  const final = await screen();
  expect(final.ending).toBe("caught");
  expect(final.roster[killer.seat].reveal?.role).toBe("Murderer");
  for (const { seat } of cards) {
    const { page } = await phones[seat].client.query(api.history.mine, {
      paginationOpts: { numItems: 5, cursor: null },
    });
    expect(page).toHaveLength(1);
    expect(page[0]).toMatchObject({
      result: seat === killer.seat ? "loss" : "win",
      detail: { kind: "hotelHistory", role: cards[seat].me!.role },
    });
  }
  await host.mutation(game.reopen, { code });
  expect((await phones[0].view()).me).toBeNull();
  expect((await screen()).roster.every((p) => p.reveal === null)).toBe(true);
  await start();
  await expect(phones[0].act(1, 101)).rejects.toThrow("ended");
  const id = await t.run(async (ctx) => (await ctx.db.query("hotels").unique())!._id);
  await t.mutation(internal.hotelMurder.timeout, { id, turn: 1 });
  expect(await screen()).toMatchObject({ phase: "night", turn: 3, news: [] });
});

test("timeouts skip missing actions, eliminated players cannot vote, the killer wins at two", async () => {
  const { host, code, phones, screen, start, advance } = await lobby();
  await host.mutation(game.settings, { code, nightSeconds: 10, daySeconds: 15 });
  await start();
  const cards = await Promise.all(phones.map((p) => p.view()));
  const killer = cards.find((c) => c.me!.role === "Murderer")!;
  const others = cards.filter((c) => c !== killer);
  await phones[killer.seat].act(1, others[0].me!.room);
  await advance(10);
  expect((await screen()).roster[others[0].seat].out).toBe(true);
  expect((await screen()).checkedOut).toEqual([others[0].me!.room]);
  await expect(phones[others[0].seat].act(2, killer.seat)).rejects.toThrow("active");
  await phones[killer.seat].act(2, others[1].seat);
  await advance(15);
  expect((await screen()).ending).toBe("alone");
});

test("ties spare everyone, guards cannot repeat and the last day ends automatically", async () => {
  const { phones, screen, start, advance } = await lobby();
  await start();
  const cards = await Promise.all(phones.map((p) => p.view()));
  const doctor = cards.find((c) => c.me!.role === "Doctor")!;
  const guarded = doctor.me!.room;
  await phones[doctor.seat].act(1, guarded);
  await advance(45);
  for (const [i, phone] of phones.entries()) await phone.act(2, (i + 1) % 4);
  expect((await screen()).news[0]).toContain("tied");
  await expect(phones[doctor.seat].act(3, guarded)).rejects.toThrow("available");
  await advance(45);
  await advance(120);
  expect((await screen()).ending).toBe("escaped");
});

test("Werewolf never sends a spectator a card or accepts their action", async () => {
  const { phones, account, screen, code, start } = await lobby(4, "werewolf");
  await start();
  const before = await screen();
  expect(before.party?.private).toBeNull();
  expect(before.party?.rows.every((p) => p.reveal === null)).toBe(true);
  const outsider = await account();
  const first = (await phones[0].view()).party!.private!;
  expect((await outsider.query(game.get, phones[0].key))?.party?.private).toBeNull();
  await expect(
    outsider.mutation(game.act, { ...phones[0].key, turn: 1, target: first.options[0].target }),
  ).rejects.toThrow("active");
  await expect(phones[0].act(1, 999)).rejects.toThrow("available");
  await phones[0].act(1, first.options[0].target);
  expect(await screen()).toEqual({ ...before, submitted: 1 });
  await expect(phones[0].act(1, first.options[0].target)).rejects.toThrow("locked");
  await expect(outsider.mutation(game.reopen, { code })).rejects.toThrow("host");
});

test("Werewolf protects a player, gives only the Seer a reading and records the village win", async () => {
  const { phones, screen, start, host, code } = await lobby(4, "werewolf");
  await start();
  const cards = await Promise.all(phones.map(async (p) => (await p.view()).party!.private!.card));
  const wolf = cards.indexOf("Wolf"),
    victim = cards.indexOf("Villager");
  await expect(phones[wolf].act(1, wolf)).rejects.toThrow("available");
  await expect(phones[victim].act(1, wolf)).rejects.toThrow("available");
  for (const [i, p] of phones.entries())
    await p.act(1, i === victim ? -1 : cards[i] === "Seer" ? wolf : victim);
  const day = await screen();
  expect(day.phase).toBe("day");
  expect(day.news[0]).toContain("safe");
  for (const [i, p] of phones.entries()) {
    const notes = (await p.view()).party!.private!.notes;
    expect(notes).toEqual(cards[i] === "Seer" ? [`Player ${wolf} is a wolf.`] : []);
    await p.act(2, i === wolf ? victim : wolf);
  }
  expect((await screen()).party).toMatchObject({ winner: "Village" });
  for (const [i, p] of phones.entries()) {
    const { page } = await p.client.query(api.history.mine, {
      paginationOpts: { numItems: 5, cursor: null },
    });
    expect(page[0]).toMatchObject({
      result: i === wolf ? "loss" : "win",
      detail: { kind: "werewolfHistory", role: cards[i] },
    });
  }
  await host.mutation(game.reopen, { code });
  expect((await phones[0].view()).party).toBeNull();
  await start();
  await expect(phones[0].act(1, -1)).rejects.toThrow("ended");
});

test("pack members see each other privately, cannot attack each other, and ties spare everyone", async () => {
  const { phones, screen, start, advance } = await lobby(8, "werewolf");
  await start();
  const cards = await Promise.all(phones.map(async (p) => (await p.view()).party!.private!));
  const wolves = cards.flatMap((p, i) => (p.card === "Wolf" ? [i] : []));
  expect(wolves).toHaveLength(2);
  expect(cards[wolves[0]].notes).toEqual(["Your pack · Player " + wolves[1]]);
  await expect(phones[wolves[0]].act(1, wolves[1])).rejects.toThrow("available");
  const targets = cards[wolves[0]].options;
  for (const [i, w] of wolves.entries()) await phones[w].act(1, targets[i].target);
  await advance(45);
  expect((await screen()).news[0]).toContain("safe");
});

test("archived rooms cannot be opened, played, restarted or advanced by old timers", async () => {
  const { t, host, code, phones, screen, start } = await lobby();
  const id = await t.run(async (ctx) => {
    const hotel = (await ctx.db.query("hotels").unique())!;
    await ctx.db.patch(hotel._id, {
      party: { kind: "velvet-coup", players: [] },
      phase: "night",
      turn: 1,
      deadline: Date.now() - 1,
    });
    return hotel._id;
  });
  await expect(host.mutation(game.create, { game: "velvet-coup" as never })).rejects.toThrow();
  expect(await screen()).toBeNull();
  await expect(start()).rejects.toThrow("Check the code");
  await expect(phones[0].act(1, 0)).rejects.toThrow("Check the code");
  await expect(host.mutation(game.reopen, { code })).rejects.toThrow("Check the code");
  await t.mutation(internal.hotelMurder.timeout, { id, turn: 1 });
  expect((await t.run((ctx) => ctx.db.get(id)))?.turn).toBe(1);
});

test("archived records stay out of paginated history and totals without deleting other matches", async () => {
  const { host, t } = await lobby();
  await t.run(async (ctx) => {
    const hotel = (await ctx.db.query("hotels").unique())!;
    const userId = hotel.hostId;
    const gameId = await ctx.db.insert("games", {
      slug: "hotel-murder",
      name: "Hotel Murder",
      historyTable: "hotelHistory",
    });
    const detailId = await ctx.db.insert("hotelHistory", {
      gameId: hotel._id,
      role: "Guest",
      room: 102,
      days: 2,
      murderer: "Bob",
    });
    await ctx.db.insert("gameHistory", { userId, gameId, detailId, result: "win" });
    const archived = await ctx.db.insert("games", {
      slug: "velvet-coup",
      name: "Archived",
      historyTable: "velvetHistory",
    });
    const result = await ctx.db.insert("velvetHistory", { gameId: hotel._id, score: 0, winners: [] });
    await ctx.db.insert("gameHistory", { userId, gameId: archived, detailId: result, result: "loss" });
  });
  const { page } = await host.query(api.history.mine, { paginationOpts: { cursor: null, numItems: 1 } });
  expect(page).toMatchObject([{ game: { slug: "hotel-murder" }, result: "win" }]);
  expect(await host.query(api.history.totals, {})).toEqual({ win: 1, draw: 0, loss: 0 });
  expect(await t.run((ctx) => ctx.db.query("gameHistory").collect())).toHaveLength(2);
});
