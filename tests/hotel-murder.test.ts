/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import type { Auth } from "convex/server";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api, internal } from "../convex/_generated/api";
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

async function lobby(count = 4) {
  const t = convexTest(schema, modules);
  async function account() {
    const subject = await t.run((ctx) => ctx.db.insert("users", {}));
    return t.withIdentity({ subject });
  }
  const host = await account();
  const code = await host.mutation(game.create, {});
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
  expect(publicView.roster).toEqual(phones.map((_, i) => ({ name: "Player " + i, out: false, reveal: null })));
  const outsider = await account();
  for (const client of [outsider, phones[1].client]) {
    expect((await client.query(game.get, phones[0].key))?.me).toBeNull();
    await expect(client.mutation(game.act, { ...phones[0].key, turn: 1, target: 101 })).rejects.toThrow(
      "active players",
    );
  }
  const cards = await Promise.all(phones.map((p) => p.view()));
  expect(cards.map((c) => c.me!.role).sort()).toEqual(["Detective", "Doctor", "Guest", "Murderer"]);
  expect(cards.map((c) => c.me!.room).sort()).toEqual([101, 102, 103, 104]);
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

test("a save, private clues, conviction, history and a replay with fresh secrets", async () => {
  const { host, code, phones, screen, start, t } = await lobby();
  await start();
  const cards = await Promise.all(phones.map((p) => p.view()));
  const killer = cards.find((c) => c.me!.role === "Murderer")!;
  const guest = cards.find((c) => c.me!.role === "Guest")!;
  for (const { me, seat } of cards) {
    await phones[seat].act(1, ["Murderer", "Doctor"].includes(me!.role) ? guest.me!.room : killer.me!.room);
  }
  expect(await screen()).toMatchObject({ phase: "day", submitted: 0, news: [expect.stringContaining("stopped")] });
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
  await phones[doctor.seat].act(1, 101);
  await advance(45);
  for (const [i, phone] of phones.entries()) await phone.act(2, (i + 1) % 4);
  expect((await screen()).news[0]).toContain("tied");
  await expect(phones[doctor.seat].act(3, 101)).rejects.toThrow("available");
  await advance(45);
  await advance(120);
  expect((await screen()).ending).toBe("escaped");
});
