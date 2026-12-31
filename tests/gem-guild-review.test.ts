/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import type { Auth } from "convex/server";
import { expect, test, vi } from "vitest";
import { api } from "../convex/_generated/api";
import { openTable, skipTurn, takeTurn, type TableState } from "../convex/lib/gemGuild";
import schema from "../convex/schema";

vi.mock("@convex-dev/auth/server", () => ({
  getAuthUserId: async (ctx: { auth: Auth }) => (await ctx.auth.getUserIdentity())?.subject ?? null,
}));
const modules = import.meta.glob("../convex/**/*.ts");
const game = api.gemGuild;

async function started(count: number) {
  const t = convexTest(schema, modules);
  const players = [];
  let code = "";
  for (let i = 0; i < count; i++) {
    const id = await t.run((ctx) => ctx.db.insert("users", {}));
    const client = t.withIdentity({ subject: id });
    if (i === 0) code = await client.mutation(game.create, {});
    const token = String(i).padStart(32, "0");
    await client.mutation(game.join, { code, token, name: "P" + i });
    players.push({ id, client, token });
  }
  await players[0].client.mutation(game.start, { code });
  const doc = () => t.run(async (ctx) => (await ctx.db.query("gemGuildGames").first())!);
  return { t, code, players, doc };
}
const total = (state: TableState) => state.supply.map((n, g) => n + state.players.reduce((s, p) => s + p.tokens[g], 0));

test("with two colours left, nobody can take three gems", () => {
  const s = openTable(2, 0, () => 0.5);
  s.supply = [4, 4, 0, 0, 0, 5];
  expect(takeTurn(s, { kind: "take", gems: [0, 0, 1] })).toHaveProperty("error");
  s.supply = [2, 0, 0, 0, 0, 5];
  expect(takeTurn(s, { kind: "take", gems: [0, 0, 0] })).toHaveProperty("error");
});

test("a skipped turn in the last round still ends the game", () => {
  let s = openTable(2, 0, () => 0.5);
  s.players[0].cards = [85, 86, 87];
  s = takeTurn(s, { kind: "take", gems: [0, 1, 2] }) as TableState;
  expect(s.endAt).not.toBeNull();
  expect(skipTurn(s).finished).toBe(true);
});

test("the player who stays gets the win, not the one who left", async () => {
  const { t, code, players } = await started(2);
  await players[0].client.mutation(game.leave, { code, name: "P0" });
  const rows = await t.run((ctx) => ctx.db.query("gameHistory").collect());
  expect(rows.find((r) => r.userId === players[1].id)?.result).toBe("win");
  expect(rows.find((r) => r.userId === players[0].id)?.result).toBe("loss");
});

test("a leaver's tokens go back to the supply", async () => {
  const { code, players, doc } = await started(3);
  const first = (await doc()).state!.current;
  const p = players[first];
  await p.client.mutation(game.act, { code, token: p.token, turn: 1, action: { kind: "take", gems: [0, 1, 2] } });
  await p.client.mutation(game.leave, { code, name: "P" + first });
  expect(total((await doc()).state!)).toEqual([5, 5, 5, 5, 5, 5]);
});

test("a reserved card shows only on its owner's phone, and can be bought", async () => {
  const { t, code, players, doc } = await started(2);
  const first = (await doc()).state!.current;
  const [me, rival] = [players[first], players[1 - first]];
  await me.client.mutation(game.act, { code, token: me.token, turn: 1, action: { kind: "reserve", source: "deck", level: 3 } });
  const card = (await doc()).state!.players[first].reserved[0];
  const seen = JSON.stringify([
    await rival.client.query(game.get, { code, token: rival.token }),
    await players[0].client.query(game.get, { code }),
  ]);
  expect(seen).not.toMatch(/reserved":\[\d/);
  expect(seen).not.toContain("decks");
  await rival.client.mutation(game.act, { code, token: rival.token, turn: 2, action: { kind: "take", gems: [0, 1, 2] } });
  await t.run(async (ctx) => {
    const g = (await ctx.db.query("gemGuildGames").first())!;
    g.state!.players[first].tokens = [9, 9, 9, 9, 9, 0];
    await ctx.db.patch(g._id, { state: g.state });
  });
  await me.client.mutation(game.act, { code, token: me.token, turn: 3, action: { kind: "buy", source: "reserve", card } });
  expect((await doc()).state!.players[first]).toMatchObject({ cards: [card], reserved: [] });
});

test("after someone leaves, the room can replay without them or take a new player", async () => {
  const { code, players, doc } = await started(3);
  await players[2].client.mutation(game.leave, { code, name: "P2" });
  expect((await doc()).phase).toBe("playing");
  await players[1].client.mutation(game.leave, { code, name: "P1" });
  expect((await doc()).phase).toBe("finished");
  await expect(players[0].client.mutation(game.start, { code })).rejects.toThrow("lobby");
  await players[0].client.mutation(game.reopen, { code });
  await players[1].client.mutation(game.join, { code, token: players[1].token, name: "P1" });
  await players[0].client.mutation(game.start, { code });
  expect((await doc()).seats.map((s) => s.name)).toEqual(["P0", "P1"]);
});
