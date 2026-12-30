import { v, type Infer } from "convex/values";

export const MIN_PLAYERS = 4;
export const MAX_PLAYERS = 12;
export const MIN_SECONDS = 10;
export const MAX_SECONDS = 600;
export const DAYS = 4;

export const roles = {
  Murderer: "Attack an unmarked room. Survive four votes or reach parity with the other survivors.",
  Assistant: "Find a player’s floor and share it with the murderer. You win together.",
  Drunk: "Move to a random free room or stay. You win alone if the day vote hits your room.",
  Locksmith: "Lock one room against tonight’s attack. You can’t lock the same room two nights in a row.",
  Maid: "Count the survivors on one floor, including yourself.",
  "Window Cleaner": "Count the survivors in one vertical column, including yourself.",
  Detective: "Pick another survivor to learn which floor they’re on.",
  Witness:
    "Watch one floor. If the attack is there, learn whether the murderer lives above, below or on that floor.",
  Tourist: "You sleep through the night. Compare stories and vote during the day.",
};

export const specials = [
  "Detective",
  "Locksmith",
  "Drunk",
  "Maid",
  "Assistant",
  "Window Cleaner",
  "Witness",
] as const;
export const vSpecial = v.union(...specials.map((role) => v.literal(role)));
export const vSetup = v.object({ floors: v.number(), murders: v.number(), specials: v.array(vSpecial) });
export const vMark = v.object({
  room: v.number(),
  kind: v.union(v.literal("murder"), v.literal("empty"), v.literal("vote")),
});
export type Setup = Infer<typeof vSetup>;
export type Mark = Infer<typeof vMark>;
export type Role = keyof typeof roles;
type StoredRole = Role | "Doctor" | "Guest";
type Player = {
  name: string;
  role: StoredRole;
  room: number;
  out: boolean;
  choice?: number;
  lastGuard?: number;
  clues: string[];
};

export type Ending = "caught" | "alone" | "escaped" | "drunk";
const floorOf = (n: number) => Math.floor(n / 100);
const columnOf = (n: number) => n % 100;
export const accomplice = (role: StoredRole) => role === "Murderer" || role === "Assistant";
export function won(role: StoredRole, ending: Ending) {
  if (ending === "drunk" || role === "Drunk") return role === "Drunk" && ending === "drunk";
  return accomplice(role) === (ending !== "caught");
}

// Adjustable defaults for groups without a setup chart. Up to seven players, deal one more
// role than the seats left after the murderer, so one stays unused for the murderer to claim.
// Remaining seats are Tourists.
export function defaultSetup(count: number): Setup {
  const n = Math.max(MIN_PLAYERS, count);
  return { floors: n, murders: Math.floor(n / 2), specials: specials.slice(0, n) };
}

export function setupError(config: Setup, count: number) {
  const { floors, murders, specials } = config;
  if (!Number.isInteger(floors) || floors < 2 || floors > MAX_PLAYERS) return "Open between 2 and 12 floors.";
  if (!Number.isInteger(murders) || murders < 0 || murders + count > floors * 3)
    return "Leave at least one unmarked room per player.";
  if (specials.length > count || new Set(specials).size !== specials.length)
    return "Choose unique roles, at most one per player.";
  if (specials.includes("Assistant") && count < 5) return "The assistant needs at least five players.";
}

export function hotelFloors(count: number) {
  return Array.from({ length: count }, (_, i) => {
    const base = (count - i) * 100;
    return [base + 1, base + 2, base + 3];
  });
}

function shuffle<T>(items: T[]) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

// With more roles than seats, the murderer always plays and the leftover roles stay out
// of the game. Only the murderer's team learns which, so either can claim one safely.
export function deal(names: string[], config: Setup) {
  const pool = shuffle([...config.specials]);
  const unused = pool.splice(names.length - 1);
  const deck: Role[] = ["Murderer", ...pool];
  while (deck.length < names.length) deck.push("Tourist");
  shuffle(deck);
  const keys = shuffle(hotelFloors(config.floors).flat());
  const marks: Mark[] = keys.splice(0, config.murders).map((room) => ({ room, kind: "murder" }));
  const players: Player[] = names.map((name, i) => ({
    name,
    role: deck[i],
    room: keys[i],
    out: false,
    clues: [],
  }));
  for (const p of players) {
    if (!accomplice(p.role)) continue;
    for (const ally of players) {
      if (ally !== p && accomplice(ally.role))
        p.clues.push(`${ally.role} · ${ally.name} · Room ${ally.room}`);
    }
    for (const role of unused) p.clues.push(`Unused role · ${role} · Nobody has it. Claim it to bluff.`);
  }
  return { players, marks };
}

export function openRooms(floors: number, marks: Mark[]) {
  return hotelFloors(floors)
    .flat()
    .filter((n) => !marks.some((mark) => mark.room === n));
}

export type Action = { kind: "ready" | "room" | "floor" | "column" | "person" | "move"; options: number[] };

// Only return options derived from public facts or the requesting player's own knowledge.
// Every survivor acts at once each night. Tourists tap Sleep so no phone sits idle.
export function actionFor(
  players: Player[],
  seat: number,
  phase: string,
  floors: number,
  marks: Mark[],
): Action | null {
  const me = players[seat];
  if (!me || me.out) return null;
  const rooms = openRooms(floors, marks);
  // Votes open as soon as the day starts. "dusk" is a legacy separate vote phase.
  if (phase === "day" || phase === "dusk") return { kind: "room", options: rooms };
  if (phase !== "night") return null;
  switch (me.role) {
    case "Murderer":
      return {
        kind: "room",
        options: rooms.filter((n) => !players.some((p) => accomplice(p.role) && p.room === n)),
      };
    case "Locksmith":
      return { kind: "room", options: rooms.filter((n) => n !== me.lastGuard) };
    case "Maid":
    case "Witness":
      return { kind: "floor", options: Array.from({ length: floors }, (_, i) => floors - i) };
    case "Window Cleaner":
      return { kind: "column", options: [1, 2, 3] };
    case "Detective":
    case "Assistant":
      return { kind: "person", options: players.flatMap((p, i) => (!p.out && i !== seat ? [i] : [])) };
    case "Drunk":
      return { kind: "move", options: rooms.length > players.filter((p) => !p.out).length ? [0, 1] : [0] };
    case "Tourist":
      return { kind: "ready", options: [0] };
    default:
      return null;
  }
}

export function ready(players: Player[]) {
  return players.every((p) => p.out || p.choice !== undefined);
}

function parity(players: Player[]) {
  const active = players.filter((p) => !p.out);
  return active.filter((p) => accomplice(p.role)).length * 2 >= active.length;
}

export function clearChoices(players: Player[]) {
  for (const player of players) delete player.choice;
}

export function vote(players: Player[], marks: Mark[], day: number) {
  const tally = new Map<number, number>();
  for (const { choice, out } of players)
    if (!out && choice !== undefined) tally.set(choice, (tally.get(choice) ?? 0) + 1);
  clearChoices(players);
  const highest = Math.max(...tally.values());
  const leaders = [...tally].filter(([, n]) => n === highest);
  let news = leaders.length ? "Tied vote. No room was opened." : "No votes were cast.";
  let ending: Ending | undefined;
  if (leaders.length === 1) {
    const room = leaders[0][0];
    const victim = players.find((p) => !p.out && p.room === room);
    marks.push({ room, kind: victim ? "vote" : "empty" });
    if (victim) {
      victim.out = true;
      news = `The vote eliminated ${victim.name} in room ${room}.`;
      if (victim.role === "Murderer") ending = "caught";
      else if (victim.role === "Drunk") ending = "drunk";
      else if (parity(players)) ending = "alone";
    } else news = `The vote opened room ${room}. It was empty.`;
  }
  if (!ending && day >= DAYS) ending = "escaped";
  return { news, ending };
}

// The Assistant's floor check reaches the murderer as soon as it's confirmed, so the
// murderer can use it before locking in an attack. Everything else waits for dawn.
export function share(players: Player[], seat: number, target: number, day: number) {
  const p = players[seat];
  if (p.role !== "Assistant") return;
  const killer = players.find((player) => player.role === "Murderer")!;
  const clue = `${players[target].name} is on floor ${floorOf(players[target].room)}.`;
  p.clues.unshift(`Night ${day} · ${clue}`);
  killer.clues.unshift(`Night ${day} · Assistant · ${clue}`);
}

// Resolve a night in a fixed order, whatever order the phones locked in:
// the Drunk moves, then every check reads the moved rooms, then the attack lands.
export function dawn(players: Player[], floors: number, marks: Mark[], day: number) {
  const active = players.filter((p) => !p.out);
  const killer = players.find((p) => p.role === "Murderer")!;
  const target = killer.out ? undefined : killer.choice;
  const note = (p: Player, text: string) => p.clues.unshift(`Night ${day} · ${text}`);
  const drunk = active.find((p) => p.role === "Drunk");
  if (drunk?.choice) {
    const free = openRooms(floors, marks).filter((n) => !active.some((p) => p.room === n));
    drunk.room = shuffle(free)[0];
    note(drunk, `Moved to room ${drunk.room}.`);
  }
  for (const p of active) {
    const pick = p.choice;
    if (pick === undefined) continue;
    switch (p.role) {
      case "Locksmith":
        note(p, `Locked room ${pick}.`);
        break;
      case "Maid":
      case "Window Cleaner": {
        const floor = p.role === "Maid";
        const count = active.filter((other) => (floor ? floorOf : columnOf)(other.room) === pick).length;
        note(p, `${floor ? "Floor" : "Column"} ${pick} · ${count} survivor${count === 1 ? "" : "s"}.`);
        break;
      }
      case "Detective":
        note(p, `${players[pick].name} is on floor ${floorOf(players[pick].room)}.`);
        break;
      case "Witness": {
        const home = floorOf(killer.room);
        const direction = home === pick ? "on this floor" : home > pick ? "higher" : "lower";
        note(
          p,
          target === undefined || floorOf(target) !== pick
            ? `Floor ${pick} · No attack here.`
            : `Floor ${pick} · The murderer lives ${direction}.`,
        );
        break;
      }
    }
  }
  const lock = active.find((p) => p.role === "Locksmith");
  if (lock) lock.lastGuard = lock.choice;
  clearChoices(players);
  let ending: Ending | undefined;
  let news = "No room was attacked.";
  if (target !== undefined) {
    const victim = players.find((p) => !p.out && p.room === target);
    if (lock?.lastGuard === target) news = `Room ${target} was locked. The attack failed.`;
    else if (victim) {
      victim.out = true;
      marks.push({ room: target, kind: "murder" });
      news = `${victim.name} was murdered in room ${target}.`;
      if (parity(players)) ending = "alone";
    } else {
      marks.push({ room: target, kind: "empty" });
      news = `The attack found room ${target} empty.`;
    }
  }
  return { news, ending };
}
