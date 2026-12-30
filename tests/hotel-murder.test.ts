/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import type { Auth } from "convex/server";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api, internal } from "../convex/_generated/api";
import { hotelFloors, roles, accomplice, type Setup } from "../convex/lib/hotelMurder";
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

test("the host, spectators and other phones never see occupancy or another player's card", async () => {
  const { account, phones, screen, start, advance } = await lobby(9);
  await start();
  await advance(45);
  const pub = await screen();
  expect(pub).toMatchObject({ phase: "day", me: null, day: 1 });
  expect(pub).not.toHaveProperty("rooms");
  expect(pub.roster).toEqual(phones.map((_, i) => ({ name: "Player " + i, out: false, reveal: null })));
  for (const client of [await account(), phones[1].client]) {
    expect(await client.query(game.get, phones[0].key)).toEqual({ ...pub, isHost: false });
    await expect(client.mutation(game.act, { ...phones[0].key, turn: 2, target: 0 })).rejects.toThrow(
      "active",
    );
  }
  const cards = await Promise.all(phones.map(async (p) => (await p.view()).me!));
  expect(cards.map((p) => p.role).sort()).toEqual(Object.keys(roles).sort());
  for (const p of cards) {
    const partner = cards.find((q) => q !== p && accomplice(q.role))!;
    if (accomplice(p.role)) expect(p.clues[0]).toContain("Room " + partner.room);
    else expect(p.clues).toEqual([]);
  }
  // Votes open the moment the day starts.
  await expect(phones[0].act(2, 0)).rejects.toThrow("available");
  const room = cards[0].action!.options[0];
  await phones[0].act(2, room);
  await expect(phones[0].act(2, room)).rejects.toThrow("locked");
  expect(await screen()).toEqual({ ...pub, submitted: 1 });
});

test.each([4, 5, 6, 7, 9, 12])("%i players draw unique keys separate from initial markers", async (count) => {
  const { phones, screen, start, advance } = await lobby(count);
  await start();
  await advance(45);
  const { marks, setup } = await screen();
  expect(setup.floors).toBe(count);
  const floors = hotelFloors(count);
  expect(floors[0]).toEqual([count * 100 + 1, count * 100 + 2, count * 100 + 3]);
  expect(marks).toHaveLength(Math.floor(count / 2));
  const keys = await Promise.all(phones.map(async (p) => (await p.view()).me!.room));
  const drawn = [...keys, ...marks.map((m) => m.room)];
  expect(new Set(drawn).size).toEqual(drawn.length);
  expect(drawn.every((n) => floors.flat().includes(n))).toBe(true);
  await expect(phones[0].act(2, marks[0].room)).rejects.toThrow("available");
  const options = (await phones[0].view()).me!.action!.options;
  expect(options).toHaveLength(count * 3 - marks.length);
  expect(options).toEqual((await phones[1].view()).me!.action!.options);
});

test.each([4, 5, 7])("%i players leave one role unused, which only the murderer's team learns", async (count) => {
  const { phones, screen, start } = await lobby(count);
  await start();
  const { setup } = await screen();
  expect(setup.specials).toHaveLength(count);
  const cards = await Promise.all(phones.map(async (p) => (await p.view()).me!));
  const dealt = cards.map((c) => c.role);
  expect(dealt.filter((r) => r === "Murderer")).toHaveLength(1);
  expect(dealt).not.toContain("Tourist");
  const unused = setup.specials.filter((r) => !dealt.includes(r));
  expect(unused).toHaveLength(1);
  for (const card of cards) {
    const hint = card.clues.find((c) => c.startsWith("Unused role"));
    if (accomplice(card.role)) expect(hint).toContain(unused[0]);
    else expect(hint).toBeUndefined();
  }
});

test("manual setup is host-only, validated, and deals the specified roles", async () => {
  const { phones, screen, host, code, start } = await lobby(6);
  const settings = { code, daySeconds: 40, nightSeconds: 10 };
  const setup: Setup = { floors: 5, murders: 3, specials: ["Assistant", "Witness", "Window Cleaner"] };
  await expect(phones[1].client.mutation(game.settings, { ...settings, setup })).rejects.toThrow("host");
  for (const bad of [
    { floors: 1 },
    { floors: 3.5 },
    { murders: 10 },
    { murders: -1 },
    { specials: ["Maid", "Maid"] as const },
  ]) {
    await expect(
      host.mutation(game.settings, {
        ...settings,
        setup: { ...setup, ...bad, specials: [...(bad.specials ?? setup.specials)] },
      }),
    ).rejects.toThrow();
  }
  await expect(host.mutation(game.settings, { ...settings, nightSeconds: 9 })).rejects.toThrow("seconds");
  await host.mutation(game.settings, { ...settings, setup });
  await start();
  expect(await screen()).toMatchObject({ ...settings, setup, customSetup: true });
  expect((await screen()).marks).toHaveLength(3);
  const cards = await Promise.all(phones.map(async (p) => (await p.view()).me!.role));
  expect(cards.sort()).toEqual(["Murderer", ...setup.specials, "Tourist", "Tourist"].sort());
});

test.each(["Murderer", "Drunk"] as const)(
  "voting out the %s ends the match immediately, writes results, then clears secrets",
  async (role) => {
    const { host, code, phones, screen, start, t, advance } = await lobby(9);
    await start();
    await advance(45);
    const cards = await Promise.all(phones.map(async (p) => (await p.view()).me!));
    const target = cards.find((p) => p.role === role)!.room;
    for (const phone of phones) await phone.act(2, target);
    const final = await screen();
    expect(final.phase).toBe("finished");
    expect(final.ending).toBe(role === "Drunk" ? "drunk" : "caught");
    expect(final.roster.every((p) => p.reveal)).toBe(true);
    for (const [i, phone] of phones.entries()) {
      const winner =
        role === "Drunk"
          ? cards[i].role === "Drunk"
          : !["Murderer", "Assistant", "Drunk"].includes(cards[i].role);
      const { page } = await phone.client.query(api.history.mine, {
        paginationOpts: { numItems: 5, cursor: null },
      });
      expect(page).toMatchObject([
        { result: winner ? "win" : "loss", detail: { role: cards[i].role, room: cards[i].room } },
      ]);
      expect((await phone.view()).me!.won).toBe(winner);
    }
    await host.mutation(game.reopen, { code });
    expect((await phones[0].view()).me).toBeNull();
    expect((await screen()).marks).toEqual([]);
    await start();
    await expect(phones[0].act(2, 0)).rejects.toThrow("ended");
    const id = await t.run(async (ctx) => (await ctx.db.query("hotels").unique())!._id);
    await t.mutation(internal.hotelMurder.timeout, { id, turn: 2 });
    expect(await screen()).toMatchObject({ day: 1, phase: "night", turn: 3, news: [] });
  },
);

test("every survivor acts at once, and dawn resolves the Drunk's move before every check and the attack", async () => {
  const { phones, screen, start, advance } = await lobby(9);
  await start();
  await advance(45);
  const cards = await Promise.all(phones.map(async (p) => (await p.view()).me!));
  const index = (role: string) => cards.findIndex((p) => p.role === role);
  const phone = (role: string) => phones[index(role)];
  const read = async (role: string) => (await phone(role).view()).me!;
  const attack = cards[index("Tourist")].room;
  const floor = Math.floor(attack / 100);
  const empty = (await read("Drunk")).action!.options.find((n) => !cards.some((c) => c.room === n))!;
  for (const p of phones) await p.act(2, empty);
  expect((await screen()).marks).toContainEqual({ room: empty, kind: "empty" });
  // Every phone gets a prompt at the same time, so an idle phone never gives a role away.
  for (const p of phones) expect((await p.view()).me!.action).not.toBeNull();
  expect((await read("Tourist")).action).toEqual({ kind: "ready", options: [0] });
  await expect(phone("Murderer").act(3, cards[index("Assistant")].room)).rejects.toThrow("available");
  // Lock in against the old call order. The result must not depend on who taps first.
  await phone("Witness").act(3, floor);
  await phone("Detective").act(3, index("Drunk"));
  await phone("Window Cleaner").act(3, attack % 100);
  await phone("Maid").act(3, floor);
  expect((await read("Maid")).clues).toEqual([]);
  await phone("Assistant").act(3, index("Tourist"));
  expect((await read("Murderer")).clues[0]).toContain("floor " + floor);
  await phone("Murderer").act(3, attack);
  await phone("Locksmith").act(3, attack);
  await phone("Tourist").act(3, 0);
  expect(await screen()).toMatchObject({ phase: "night", submitted: 8 });
  await phone("Drunk").act(3, 1);
  const moved = await read("Drunk");
  expect([...cards.map((p) => p.room), empty]).not.toContain(moved.room);
  cards[index("Drunk")] = moved;
  expect((await read("Maid")).clues[0]).toContain(
    `${cards.filter((p) => Math.floor(p.room / 100) === floor).length} survivor`,
  );
  expect((await read("Window Cleaner")).clues[0]).toContain(
    `${cards.filter((p) => p.room % 100 === attack % 100).length} survivor`,
  );
  expect((await read("Detective")).clues[0]).toContain("floor " + Math.floor(moved.room / 100));
  const home = Math.floor(cards[index("Murderer")].room / 100);
  expect((await read("Witness")).clues[0]).toContain(
    home > floor ? "higher" : home < floor ? "lower" : "on this floor",
  );
  expect(await screen()).toMatchObject({
    phase: "day",
    day: 2,
    news: [
      expect.stringMatching(/^Morning 2 · Room \d+ was locked/),
      expect.stringMatching(/^Vote 1 · /),
      "Morning 1 · No room was attacked.",
    ],
  });
  expect((await screen()).marks.some((m) => m.room === attack)).toBe(false);
  for (const [i, p] of phones.entries()) await p.act(4, cards[i].room);
  expect((await screen()).news[0]).toContain("Tied");
  await expect(phone("Locksmith").act(5, attack)).rejects.toThrow("available");
});

test("a vote elimination hides the role, a murder reaches parity and the dead cannot act", async () => {
  const { phones, screen, start, host, code, advance } = await lobby(6);
  await host.mutation(game.settings, {
    code,
    nightSeconds: 10,
    daySeconds: 10,
    setup: { floors: 5, murders: 2, specials: ["Assistant"] },
  });
  await start();
  await advance(10);
  const cards = await Promise.all(phones.map(async (p) => (await p.view()).me!));
  const targets = cards.flatMap((p, i) => (p.role === "Tourist" ? [i] : []));
  for (const p of phones) await p.act(2, cards[targets[0]].room);
  expect((await screen()).roster[targets[0]]).toMatchObject({ out: true, reveal: null });
  await expect(phones[targets[0]].act(3, 1)).rejects.toThrow("active");
  await phones[cards.findIndex((p) => p.role === "Murderer")].act(3, cards[targets[1]].room);
  await phones[cards.findIndex((p) => p.role === "Assistant")].act(3, targets[1]);
  for (const i of targets.slice(1)) await phones[i].act(3, 0);
  expect(await screen()).toMatchObject({ ending: "alone", phase: "finished" });
  expect((await screen()).marks).toContainEqual({ kind: "murder", room: cards[targets[1]].room });
});

test("timeouts skip missed roles, a vacant attack marks empty, and the fourth vote ends the game", async () => {
  const { phones, screen, start, host, code, advance } = await lobby();
  await host.mutation(game.settings, {
    code,
    nightSeconds: 10,
    daySeconds: 10,
    setup: { floors: 4, murders: 0, specials: [] },
  });
  await start();
  await advance(10);
  const cards = await Promise.all(phones.map(async (p) => (await p.view()).me!));
  await advance(10);
  const empty = hotelFloors(4)
    .flat()
    .find((n) => !cards.some((c) => c.room === n))!;
  await phones[cards.findIndex((p) => p.role === "Murderer")].act(3, empty);
  await advance(10);
  expect((await screen()).marks).toEqual([{ kind: "empty", room: empty }]);
  for (let i = 0; i < 5; i++) await advance(10);
  expect(await screen()).toMatchObject({ ending: "escaped", phase: "finished", day: 4 });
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
