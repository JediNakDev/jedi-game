/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import type { Auth } from "convex/server";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api } from "../convex/_generated/api";
import schema from "../convex/schema";

vi.mock("@convex-dev/auth/server", () => ({
  getAuthUserId: async (ctx: { auth: Auth }) => (await ctx.auth.getUserIdentity())?.subject ?? null,
}));
const modules = import.meta.glob("../convex/**/*.ts");
const game = api.gemGuild;
beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

async function lobby(count = 2) {
  const t = convexTest(schema, modules);
  async function account() {
    const subject = await t.run((ctx) => ctx.db.insert("users", {}));
    return t.withIdentity({ subject });
  }
  const host = await account();
  const code = await host.mutation(game.create, {});
  const phones = [];
  for (let i = 0; i < count; i++) {
    const client = i === 0 ? host : await account();
    const key = { code, token: String(i).padStart(32, "0") };
    await client.mutation(game.join, { ...key, name: "Player " + i });
    phones.push({ client, key, view: async () => (await client.query(game.get, key))!, act: (turn: number, action: unknown) => client.mutation(game.act, { ...key, turn, action }) });
  }
  const screen = async () => (await host.query(game.get, { code }))!;
  const start = () => host.mutation(game.start, { code });
  const advance = async (seconds: number) => { await vi.advanceTimersByTimeAsync(seconds * 1000 + 1); await t.finishInProgressScheduledFunctions(); };
  return { t, account, host, code, phones, screen, start, advance };
}

test("convex: joining, full room, wrong token and wrong turn", async () => {
  const { account, code, phones, screen, start } = await lobby(5);
  const extra = await account();
  await expect(extra.mutation(game.join, { code, token: "a".repeat(32), name: "Extra" })).rejects.toThrow("full");
  await expect(phones[1].client.mutation(game.act, { ...phones[1].key, token: "x".repeat(32), turn: 1, action: { kind: "pass" } })).rejects.toThrow();
  await start();
  const view = await phones[0].view();
  expect(view.state).not.toHaveProperty("decks");
  expect(view.state!.deckCounts).toHaveLength(3);
  expect((await screen()).me).toBeNull();
  expect(view.me).toEqual({ reserved: [] });
  await expect(phones[0].act(999, { kind: "pass" })).rejects.toThrow("ended");
  await expect(phones[1].act(view.turn, { kind: "pass" })).rejects.toThrow("not your turn");
});

test("convex: only the waiting-room host can change winning points", async () => {
  const { t, host, account, code, screen, start } = await lobby();
  expect((await screen()).winningPoints).toBe(15);
  // Rooms saved before this setting existed retain the standard target.
  await t.run(async (ctx) => {
    const room = (await ctx.db.query("gemGuildGames").first())!;
    await ctx.db.patch(room._id, { winningPoints: undefined });
  });
  expect((await screen()).winningPoints).toBe(15);
  const visitor = await account();
  await expect(visitor.mutation(game.settings, { code, turnLimit: 0, winningPoints: 20 })).rejects.toThrow("host");
  for (const winningPoints of [0, -1, 20.5, 101]) {
    await expect(host.mutation(game.settings, { code, turnLimit: 0, winningPoints })).rejects.toThrow("whole number");
  }
  await host.mutation(game.settings, { code, turnLimit: 0, winningPoints: 20 });
  // Existing clients changing only the timer preserve the selected target.
  await host.mutation(game.settings, { code, turnLimit: 0 });
  expect((await screen()).winningPoints).toBe(20);
  await start();
  await expect(host.mutation(game.settings, { code, turnLimit: 0, winningPoints: 15 })).rejects.toThrow("already started");
});

test("convex: a 20-point target waits past 15, finishes equal turns and survives replay", async () => {
  const { t, host, code, phones, screen, start } = await lobby();
  await host.mutation(game.settings, { code, turnLimit: 0, winningPoints: 20 });
  await start();
  const first = (await screen()).state!.current;
  async function givePoints(cards: number[]) {
    await t.run(async (ctx) => {
      const room = (await ctx.db.query("gemGuildGames").first())!;
      room.state!.players[first].cards = cards;
      await ctx.db.patch(room._id, { state: room.state });
    });
  }
  await givePoints([85, 86, 87]);
  await phones[first].act((await screen()).turn, { kind: "take", gems: [0, 1, 2] });
  expect((await screen()).state!.endAt).toBeNull();
  await host.mutation(game.skip, { code, turn: (await screen()).turn });
  await givePoints([85, 86, 87, 88]);
  await phones[first].act((await screen()).turn, { kind: "take", gems: [0, 1, 2] });
  expect((await screen()).phase).toBe("playing");
  expect((await screen()).state!.endAt).toBe(2);
  await host.mutation(game.skip, { code, turn: (await screen()).turn });
  expect((await screen()).phase).toBe("finished");
  expect((await screen()).state!.winners).toEqual([first]);
  expect(await t.run((ctx) => ctx.db.query("gemGuildHistory").collect())).toHaveLength(2);
  await start();
  expect((await screen()).winningPoints).toBe(20);
  expect((await screen()).state!.endAt).toBeNull();
  await host.mutation(game.leave, { code, name: "Player 1" });
  await host.mutation(game.reopen, { code });
  expect((await screen()).winningPoints).toBe(20);
});

test("convex: timeout skips and history written once when one player remains", async () => {
  const { host, code, phones, start, advance, t } = await lobby(2);
  await host.mutation(game.settings, { code, turnLimit: 60 });
  await start();
  await advance(61);
  const view = await phones[0].view();
  expect(view.turn).toBe(2);
  // Remove one player via host leave -> one remains -> finish, history once
  await host.mutation(game.leave, { code, name: "Player 1" });
  const finished = await phones[0].view();
  expect(finished.phase).toBe("finished");
  const rows = await t.run((ctx) => ctx.db.query("gemGuildHistory").collect());
  expect(rows).toHaveLength(2);
  const hist = await t.run((ctx) => ctx.db.query("gameHistory").collect());
  expect(hist.map((h) => h.result).sort()).toEqual(["loss", "win"]);
});
import { openTable, takeTurn, priceFor, bonuses, pointsOf, winners, skipTurn, removePlayer, costOf, designOf, qualifying, supplyFor, type Action, type TableState } from "../convex/lib/gemGuild";

function rng(seed = 1) { let s = seed; return () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; }; }
function ok(r: unknown): TableState { expect(r).not.toHaveProperty("error"); return r as TableState; }
function err(r: unknown) { expect(r).toHaveProperty("error"); }

test("setup: supply, rows, decks, patrons, 90 cards", () => {
  const s = openTable(3, 1, rng());
  expect(s.supply).toEqual([5, 5, 5, 5, 5, 5]);
  expect(s.rows.flat()).toHaveLength(12);
  expect(s.decks.flat()).toHaveLength(78);
  expect(s.patrons).toHaveLength(4);
  expect(s.current).toBe(1);
  const all = [...s.rows.flat(), ...s.decks.flat()];
  expect(new Set(all).size).toBe(90);
  expect(openTable(2, 0, rng()).supply[0]).toBe(4);
  expect(openTable(4, 0, rng()).supply[0]).toBe(7);
  expect(openTable(5, 0, rng()).supply).toEqual([8, 8, 8, 8, 8, 6]);
  expect(openTable(5, 0, rng()).patrons).toHaveLength(6);
  expect(() => openTable(6, 0, rng())).toThrow();
  expect(() => openTable(1, 0, rng())).toThrow();
});

test("cost rotation and bonuses", () => {
  expect(costOf(0)).toEqual([0, 1, 1, 1, 0]); // Riverbed bonus pearl
  expect(costOf(1)).toEqual([0, 0, 1, 1, 1]); // bonus lapis shifts
  expect(bonuses([0, 1, 5])).toEqual([2, 1, 0, 0, 0]);
  expect(priceFor(0, [1, 0, 0, 0, 0])).toEqual([0, 1, 1, 1, 0, 0]);
});

test("take three, two-of-a-kind, returns over ten, invalid", () => {
  let s = openTable(2, 0, rng());
  s = ok(takeTurn(s, { kind: "take", gems: [0, 1, 2] }));
  expect(s.players[0].tokens).toEqual([1, 1, 1, 0, 0, 0]);
  err(takeTurn(s, { kind: "take", gems: [0, 0] })); // only 3 left
  s = ok(takeTurn(s, { kind: "take", gems: [3, 4, 0] }));
  // give player 0 many tokens via repeated takes is slow; test returns by crafting state
  const crafted: TableState = JSON.parse(JSON.stringify(s));
  crafted.players[crafted.current].tokens = [4, 4, 2, 0, 0, 0];
  err(takeTurn(crafted, { kind: "take", gems: [0, 1, 2] })); // would be 13, no returns
  const done = ok(takeTurn(crafted, { kind: "take", gems: [0, 1, 2], returns: [1, 1, 1, 0, 0, 0] }));
  expect(done.players[0].tokens.reduce((a, b) => a + b, 0)).toBe(10);
  err(takeTurn(s, { kind: "take", gems: [0, 1, 1] }));
  err(takeTurn(s, { kind: "take", gems: [9, 1, 2] }));
  err(takeTurn(s, { kind: "take", gems: [0, 1] }));
});

test("buy with bonus and gold, reserve table and deck, reserve cap", () => {
  const s = openTable(2, 0, rng());
  const card = s.rows[0][0];
  // craft affordable
  const c: TableState = JSON.parse(JSON.stringify(s));
  c.players[0].tokens = [5, 5, 5, 5, 5, 5];
  const bought = ok(takeTurn(c, { kind: "buy", card, source: "table" }));
  expect(bought.players[0].cards).toContain(card);
  expect(bought.rows.flat()).not.toContain(card);
  const r: TableState = JSON.parse(JSON.stringify(s));
  r.players[0].tokens = [0, 0, 0, 0, 0, 0];
  const res = ok(takeTurn(r, { kind: "reserve", source: "deck", level: 2 }));
  expect(res.players[0].reserved).toHaveLength(1);
  expect(res.players[0].tokens[5]).toBe(1);
  expect(res.lastMove).toBe("reserved a level 2 card from the deck"); // no card id leak
  const cap: TableState = JSON.parse(JSON.stringify(s));
  cap.players[0].reserved = [0, 1, 2];
  err(takeTurn(cap, { kind: "reserve", source: "deck", level: 1 }));
});

test("patron auto, choice, pass only when stuck, skip and remove", () => {
  const s = openTable(2, 0, rng());
  // player 0 owns cards giving bonuses [4,3,0,0,0] via ids: bonus0 cards 0,5,10,15 and bonus1 1,6,11
  const c: TableState = JSON.parse(JSON.stringify(s));
  c.players[0].cards = [0, 5, 10, 15, 1, 6, 11];
  c.patrons = [0, 1, 2];
  const after = ok(takeTurn(c, { kind: "take", gems: [0, 1, 2] }));
  expect(after.players[0].patrons).toContain(0);
  expect(after.patrons).not.toContain(0);
  const stuck: TableState = JSON.parse(JSON.stringify(s));
  stuck.supply = [0, 0, 0, 0, 0, 0]; stuck.rows = [[], [], []]; stuck.decks = [[], [], []];
  stuck.players[0].reserved = [0, 1, 2]; stuck.players[0].tokens = [0, 0, 0, 0, 0, 0];
  expect(ok(takeTurn(stuck, { kind: "pass" }))).toBeTruthy();
  err(takeTurn(s, { kind: "pass" }));
  expect(skipTurn(s).current).toBe(1);
  expect(ok(removePlayer(s, 0))).toMatchObject({ finished: true });
  err(removePlayer(s, 9));
});

/** Buys the best card it can, else works towards the closest one, returning what it needs least. */
function botTurn(s: TableState, random: () => number): Action {
  const p = s.players[s.current];
  const owned = bonuses(p.cards);
  const short = (id: number) => priceFor(id, owned).slice(0, 5).reduce((n, c, g) => n + Math.max(0, c - p.tokens[g]), 0) - p.tokens[5];
  const worth = (id: number) => short(id) - designOf(id).points * 0.8;
  const open = [...p.reserved, ...s.rows.flat()].sort((a, b) => worth(a) - worth(b));
  const withPatron = (a: Action): Action => {
    const met = qualifying(s.patrons, a.kind === "buy" ? [...p.cards, a.card] : p.cards);
    return met.length > 1 ? { ...a, patron: met[0] } : a;
  };
  const buy = open.filter((id) => short(id) <= 0).sort((a, b) => designOf(b).points - designOf(a).points)[0];
  if (buy !== undefined) return withPatron({ kind: "buy", card: buy, source: p.reserved.includes(buy) ? "reserve" : "table" });
  const need = priceFor(open[0], owned).map((c, g) => c - p.tokens[g]);
  const returnsFor = (gains: number[]) => {
    const after = p.tokens.map((n, g) => n + gains[g]);
    const returns = [0, 0, 0, 0, 0, 0];
    while (after.reduce((a, b) => a + b, 0) > 10) {
      const g = [0, 1, 2, 3, 4, 5].filter((x) => after[x] > 0).sort((x, y) => need[x] - need[y])[0];
      after[g]--; need[g]++; returns[g]++;
    }
    return returns;
  };
  const left = [0, 1, 2, 3, 4].filter((g) => s.supply[g] > 0).sort((a, b) => need[b] - need[a]);
  if (left.length === 0 || (p.reserved.length < 3 && random() < 0.12)) {
    if (p.reserved.length >= 3) return withPatron({ kind: "pass" });
    const returns = returnsFor([0, 0, 0, 0, 0, s.supply[5] > 0 ? 1 : 0]);
    const card = open.find((id) => !p.reserved.includes(id))!;
    return withPatron({ kind: "reserve", source: "table", card, returns });
  }
  const gems = left.slice(0, 3);
  return withPatron({ kind: "take", gems, returns: returnsFor([0, 1, 2, 3, 4, 5].map((g) => (gems.includes(g) ? 1 : 0))) });
}

test("random full games conserve tokens and cards and finish", () => {
  for (const seats of [2, 3, 4, 5]) {
    const rounds = [];
    for (let seed = 1; seed <= 50; seed++) {
      const random = rng(seed * 7919 + seats);
      let s = openTable(seats, seed % seats, random);
      while (!s.finished) {
        s = ok(takeTurn(s, botTurn(s, random)));
        expect(s.supply.map((n, g) => n + s.players.reduce((a, p) => a + p.tokens[g], 0))).toEqual(supplyFor(seats));
        expect(Math.min(...s.supply)).toBeGreaterThanOrEqual(0);
        const cards = [...s.rows.flat(), ...s.decks.flat(), ...s.players.flatMap((p) => [...p.cards, ...p.reserved])];
        expect(cards).toHaveLength(90);
        expect(new Set(cards).size).toBe(90);
        expect(s.rounds).toBeLessThan(120);
      }
      expect(new Set(s.players.map((p) => p.turns)).size).toBe(1);
      expect(pointsOf(s.players[winners(s)[0]])).toBeGreaterThanOrEqual(15);
      rounds.push(s.rounds);
    }
    rounds.sort((a, b) => a - b);
    if (process.env.BALANCE) console.log(seats, "players:", rounds[0], rounds[25], rounds[49], "rounds");
  }
});
