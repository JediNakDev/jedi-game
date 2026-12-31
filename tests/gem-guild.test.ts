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
  const { account, host, code, phones, screen, start } = await lobby(4);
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
  expect(rows).toHaveLength(1);
  const hist = await t.run((ctx) => ctx.db.query("gameHistory").collect());
  expect(hist).toHaveLength(1);
});
import { openTable, takeTurn, priceFor, bonuses, pointsOf, winners, skipTurn, removePlayer, costOf, PATRONS, type TableState } from "../convex/lib/gemGuild";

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
  expect(() => openTable(5, 0, rng())).toThrow();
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
  expect(ok(removePlayer(s, 0)).players).toHaveLength(1);
  err(removePlayer(s, 9));
});

test("random full games conserve tokens and cards and finish", () => {
  for (let seed = 1; seed <= 20; seed++) {
    let s: TableState;
    // Full deterministic-ish loop with returns handling
    s = openTable(2 + (seed % 3), seed % 2, rng(seed * 13 + 3));
    let guard = 0;
    while (!s.finished && guard++ < 10000) {
      const seat = s.current; const p = s.players[seat]; const b = bonuses(p.cards);
      const canBuy = (id: number) => { const c = priceFor(id, b); let g = 0; for (let i = 0; i < 5; i++) if (p.tokens[i] < c[i]) g += c[i] - p.tokens[i]; return p.tokens[5] >= g; };
      const affordable = s.rows.flat().filter(canBuy).sort((x, y) => y - x)[0];
      const affordableRes = p.reserved.filter(canBuy).sort((x, y) => y - x)[0];
      let action: Parameters<typeof takeTurn>[1] | null = affordable !== undefined ? { kind: "buy", card: affordable, source: "table" } : affordableRes !== undefined ? { kind: "buy", card: affordableRes, source: "reserve" } : null;
      if (!action && p.reserved.length < 3 && s.rows.flat().length) action = { kind: "reserve", source: "table", card: s.rows.flat()[0] };
      if (!action) {
        const avail = [0, 1, 2, 3, 4].filter((g) => s.supply[g] > 0);
        if (avail.length >= 3) action = { kind: "take", gems: avail.slice(0, 3) };
        else if (avail.length) action = { kind: "take", gems: avail.slice(0, 1) };
        else action = { kind: "pass" };
      }
      let r = takeTurn(s, action);
      if ("error" in r) { for (const pi of s.patrons) { const t = takeTurn(s, { ...action, patron: pi }); if (!("error" in t)) { r = t; break; } } }
      if ("error" in r) {
        // add returns: return all but 10
        const gains = action.kind === "take" ? action.gems.reduce((a: number[], g: number) => { a[g]++; return a; }, [0, 0, 0, 0, 0, 0]) : [0, 0, 0, 0, 0, 0];
        if (action.kind === "reserve" && s.supply[5] > 0) gains[5]++;
        const after = p.tokens.map((n, i) => n + gains[i]);
        const excess = after.reduce((a, b) => a + b, 0) - 10;
        if (excess > 0) {
          const returns = [0, 0, 0, 0, 0, 0]; let left = excess;
          for (let i = 0; i < 6 && left > 0; i++) { const take = Math.min(after[i], left); returns[i] = take; left -= take; }
          if (action.kind === "take" || action.kind === "reserve") r = takeTurn(s, { ...action, returns });
        }
      }
      if ("error" in r) { const p2 = takeTurn(s, { kind: "pass" }); s = "error" in p2 ? skipTurn(s) : p2; }
      else s = r;
      const total = s.supply.reduce((a, b) => a + b, 0) + s.players.reduce((a, pl) => a + pl.tokens.reduce((x, y) => x + y, 0), 0);
      const per = s.players.length === 2 ? 4 : s.players.length === 3 ? 5 : 7;
      expect(total).toBe(per * 5 + 5);
      const allCards = [...s.rows.flat(), ...s.decks.flat(), ...s.players.flatMap((pl) => [...pl.cards, ...pl.reserved])];
      expect(new Set(allCards).size).toBe(90);
      expect(allCards).toHaveLength(90);
    }
    expect(s.finished).toBe(true);
    expect(winners(s).length).toBeGreaterThan(0);
    expect(pointsOf(s.players[winners(s)[0]])).toBeGreaterThanOrEqual(15);
  }
});
