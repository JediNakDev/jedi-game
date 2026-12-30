import { v, type Infer } from "convex/values";

export const ROUNDS = 5;
export const houses = ["Crown", "Lantern", "Rose"];
export const court = v.object({
  kind: v.literal("velvet-coup"),
  players: v.array(
    v.object({
      house: v.number(),
      score: v.number(),
      choice: v.optional(v.number()),
      claim: v.optional(v.number()),
      report: v.optional(v.string()),
    }),
  ),
  winners: v.optional(v.array(v.number())),
});
type Court = Infer<typeof court>;
const randomHouse = () => Math.floor(Math.random() * houses.length);
export function seatCourt(count: number): Court {
  return {
    kind: "velvet-coup",
    players: Array.from({ length: count }, () => ({ house: randomHouse(), score: 0 })),
  };
}

export function courtView(state: Court, names: string[], seat: number, claiming: boolean) {
  const { players, winners } = state;
  const me = players[seat];
  const options = claiming
    ? houses.map((label, target) => ({ label, target }))
    : [
        ...players.flatMap((p, i) =>
          p.claim === undefined || seat === i ? [] : [{ label: names[i] + " · " + houses[p.claim], target: i }],
        ),
        { label: "Pass", target: -1 },
      ];
  return {
    kind: state.kind,
    winners,
    rows: players.map((p, i) => ({
      name: names[i],
      score: p.score,
      report: p.report,
      claim: p.claim === undefined ? null : houses[p.claim],
      reveal: winners ? houses[p.house] : null,
    })),
    private: me
      ? {
          card: houses[me.house],
          choice: me.choice,
          options,
          notes: [],
          prompt: claiming
            ? "Claim any house, even if it isn’t yours. A caught bluff earns no seals."
            : "Challenge a false claim for +2 seals. A wrong challenge costs 1 seal. You can pass.",
        }
      : null,
  };
}

export function resolveCourt(state: Court, names: string[], claiming: boolean, round: number) {
  const { players } = state;
  if (claiming) {
    for (const p of players) {
      p.claim = p.choice;
      delete p.choice;
    }
    return "The houses have spoken. Who’s bluffing?";
  }
  // Freeze all claims and challenges until every player has been scored.
  const caught = players.map(
    (p, i) => p.claim !== undefined && p.claim !== p.house && players.some((other) => other.choice === i),
  );
  const supporters = houses.map((_, h) => players.filter((p, i) => p.claim === h && !caught[i]).length);
  for (const [i, p] of players.entries()) {
    const reward =
      p.claim === undefined || caught[i]
        ? 0
        : p.claim === 0
          ? 3
          : p.claim === 1
            ? supporters[1] === 1
              ? 4
              : 1
            : Math.min(4, supporters[2] + 1);
    const bonus = p.choice === undefined || p.choice === -1 ? 0 : caught[p.choice] ? 2 : -1;
    const before = p.score;
    p.score = Math.max(0, before + reward + bonus);
    const delta = p.score - before;
    p.report =
      (p.claim === undefined ? "No claim" : houses[p.claim] + (caught[i] ? " caught" : "")) +
      (bonus === 2 ? " · Good call" : bonus === -1 ? " · Wrong call" : "") +
      ` · ${delta >= 0 ? "+" : ""}${delta}`;
  }
  for (const p of players) {
    delete p.choice;
    delete p.claim;
    if (round < ROUNDS) p.house = randomHouse();
  }
  if (round >= ROUNDS) {
    const best = Math.max(...players.map((p) => p.score));
    state.winners = players.flatMap((p, i) => (p.score === best ? [i] : []));
  }
  const exposed = names.filter((_, i) => caught[i]);
  return exposed.length ? "Caught bluffing · " + exposed.join(", ") : "No bluffs were exposed.";
}
