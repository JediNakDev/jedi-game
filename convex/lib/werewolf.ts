import { v, type Infer } from "convex/values";

export const wolfRole = v.union(
  v.literal("Wolf"),
  v.literal("Seer"),
  v.literal("Herbalist"),
  v.literal("Villager"),
);
export const village = v.object({
  kind: v.literal("werewolf"),
  players: v.array(
    v.object({
      role: wolfRole,
      out: v.boolean(),
      choice: v.optional(v.number()),
      guard: v.optional(v.number()),
      clues: v.array(v.string()),
    }),
  ),
  winner: v.optional(v.union(v.literal("Village"), v.literal("Pack"), v.literal("Draw"))),
});
type Village = Infer<typeof village>;
export const wolfCount = (n: number) => Math.floor(n / 4);
export function populate(count: number): Village {
  const wolves = wolfCount(count);
  const roles: Infer<typeof wolfRole>[] = ["Seer", "Herbalist"];
  while (roles.length < count) roles.push(roles.length < 2 + wolves ? "Wolf" : "Villager");
  return {
    kind: "werewolf",
    players: Array.from({ length: count }, () => ({
      role: roles.splice(Math.floor(Math.random() * roles.length), 1)[0],
      out: false,
      clues: [],
    })),
  };
}

export const wolfHints = {
  Wolf: "Hunt a villager. The pack’s most popular target is attacked. A tie spares everyone.",
  Seer: "Read one player’s fate. You’ll learn if they’re a wolf at sunrise.",
  Herbalist: "Protect someone, even yourself. You can’t protect the same person twice in a row.",
  Villager: "Sleep until sunrise. Listen for conflicting stories during the vote.",
};

export function villageView(state: Village, names: string[], seat: number, night: boolean) {
  const { players, winner } = state;
  const me = players[seat];
  const pack = players.flatMap((p, i) => (p.role === "Wolf" && !p.out && i !== seat ? [names[i]] : []));
  const options = names.flatMap((label, target) => {
    const p = players[target];
    if (!me || me.out || p.out || winner) return [];
    const valid = !night
      ? target !== seat
      : me.role === "Wolf"
        ? p.role !== "Wolf"
        : me.role === "Herbalist"
          ? target !== me.guard
          : me.role === "Seer" && target !== seat;
    return valid ? [{ label, target }] : [];
  });
  if (night && me?.role === "Villager" && !me.out && !winner) options.push({ label: "Sleep", target: -1 });
  return {
    kind: state.kind,
    winner,
    rows: players.map((p, i) => ({ name: names[i], out: p.out, reveal: winner ? p.role : null })),
    private: me
      ? {
          card: me.role,
          choice: me.choice,
          options,
          notes: [...(me.role === "Wolf" && pack.length ? ["Your pack · " + pack.join(", ")] : []), ...me.clues],
          prompt: night ? wolfHints[me.role] : "Vote to banish a suspected wolf. A tie spares everyone.",
        }
      : null,
  };
}

export function resolveVillage(state: Village, names: string[], night: boolean, round: number) {
  const { players } = state;
  const active = players.filter((p) => !p.out);
  const votes = active.filter((p) => !night || p.role === "Wolf");
  const counts = players.map((_, i) => votes.filter((p) => p.choice === i).length);
  const top = Math.max(...counts);
  const victim = top && counts.indexOf(top) === counts.lastIndexOf(top) ? counts.indexOf(top) : -1;
  let news = night ? "The village woke up safe." : "Nobody was banished.";
  if (night) {
    for (const p of active) {
      if (p.role === "Herbalist") p.guard = p.choice;
      if (p.role === "Seer" && p.choice !== undefined) {
        p.clues.unshift(
          `${names[p.choice]} is ${players[p.choice].role === "Wolf" ? "a wolf" : "on the village team"}.`,
        );
      }
    }
  }
  if (victim >= 0 && !(night && active.some((p) => p.role === "Herbalist" && p.guard === victim))) {
    players[victim].out = true;
    news = names[victim] + (night ? " fell to the wolves." : " was banished.");
  }
  for (const p of players) delete p.choice;
  const alive = players.filter((p) => !p.out);
  const wolves = alive.filter((p) => p.role === "Wolf").length;
  if (!wolves) state.winner = "Village";
  else if (wolves * 2 >= alive.length) state.winner = "Pack";
  else if (!night && round >= players.length) state.winner = "Draw";
  return news;
}
