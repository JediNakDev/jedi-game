import { v, type Infer } from "convex/values";

export const MIN_PLAYERS = 4;
export const MAX_PLAYERS = 12;
export const MIN_SECONDS = 10;
export const MAX_SECONDS = 600;
export const DAYS = 4;

export const roles = {
  Murderer: "Attack an unmarked room. Survive four votes or reach parity with the other survivors.",
  Assistant: "Find a player’s floor and share it with the murderer. You win together.",
  Drunk: "Move to a random free room or stay. You win alone if the dusk vote hits your room.",
  Locksmith: "Lock one room against tonight’s attack. You can’t lock the same room two nights in a row.",
  Maid: "Count the survivors on one floor, including yourself.",
  "Window Cleaner": "Count the survivors in one vertical column, including yourself.",
  Detective: "Pick another survivor to learn which floor they’re on.",
  Witness:
    "Watch one floor. If the attack is there, learn whether the murderer lives above, below or on that floor.",
  Tourist: "You sleep through the night. Compare stories during the day and vote at dusk.",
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

export const calls = [
  "Drunk",
  "Locksmith",
  "Maid",
  "Window Cleaner",
  "Detective",
  "Murderer",
  "Witness",
] as const;
export const vCall = v.union(...calls.map((role) => v.literal(role)));
type Call = (typeof calls)[number];
type Phase = "day" | "dusk" | "night";
export type Ending = "caught" | "alone" | "escaped" | "drunk";
const floorOf = (n: number) => Math.floor(n / 100);
const columnOf = (n: number) => n % 100;
export const accomplice = (role: StoredRole) => role === "Murderer" || role === "Assistant";
export function won(role: StoredRole, ending: Ending) {
  if (ending === "drunk" || role === "Drunk") return role === "Drunk" && ending === "drunk";
  return accomplice(role) === (ending !== "caught");
}

// Adjustable defaults for groups without a setup chart. Remaining seats are Tourists.
export function defaultSetup(count: number): Setup {
  const n = Math.max(MIN_PLAYERS, count);
  return { floors: n, murders: Math.floor(n / 2), specials: specials.slice(0, n - 2) };
}

export function setupError(config: Setup, count: number) {
  const { floors, murders, specials } = config;
  if (!Number.isInteger(floors) || floors < 2 || floors > MAX_PLAYERS) return "Open between 2 and 12 floors.";
  if (!Number.isInteger(murders) || murders < 0 || murders + count > floors * 3)
    return "Leave at least one unmarked room per player.";
  if (specials.length >= count || new Set(specials).size !== specials.length)
    return "Choose unique roles and leave a seat for the murderer.";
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

export function deal(names: string[], config: Setup) {
  const deck: Role[] = ["Murderer", ...config.specials];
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
  }
  return { players, marks };
}

export function openRooms(floors: number, marks: Mark[]) {
  return hotelFloors(floors)
    .flat()
    .filter((n) => !marks.some((mark) => mark.room === n));
}

function called(p: Player, call: Call) {
  return p.role === call || (call === "Murderer" && p.role === "Assistant");
}

export function nextCall(players: Player[], after?: Call) {
  return calls
    .slice(after ? calls.indexOf(after) + 1 : 0)
    .find((c) => players.some((p) => !p.out && called(p, c)));
}

export type Action = { kind: "ready" | "room" | "floor" | "column" | "person" | "move"; options: number[] };

// Only return options derived from public facts or the requesting player's own knowledge.
export function actionFor(
  players: Player[],
  seat: number,
  phase: string,
  call: Call | undefined,
  floors: number,
  marks: Mark[],
): Action | null {
  const me = players[seat];
  if (!me || me.out) return null;
  if (phase === "day") return { kind: "ready", options: [0] };
  const rooms = openRooms(floors, marks);
  if (phase === "dusk") return { kind: "room", options: rooms };
  if (phase !== "night" || !call || !called(me, call)) return null;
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
    default:
      return null;
  }
}

export function ready(players: Player[], phase: Phase, call?: Call) {
  return players.every(
    (p) => p.out || (phase === "night" && call && !called(p, call)) || p.choice !== undefined,
  );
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

// Apply a confirmed action once. A partner can read the Assistant's clue before locking in.
// The murder stays pending until the Witness has acted.
export function takeAction(
  players: Player[],
  seat: number,
  target: number,
  floors: number,
  marks: Mark[],
  day: number,
) {
  const p = players[seat];
  const active = players.filter((player) => !player.out);
  const note = (text: string) => p.clues.unshift(`Night ${day} · ${text}`);
  const killer = active.find((player) => player.role === "Murderer")!;
  switch (p.role) {
    case "Drunk": {
      if (!target) break;
      const free = openRooms(floors, marks).filter((n) => !active.some((player) => player.room === n));
      p.room = shuffle(free)[0];
      note(`Moved to room ${p.room}.`);
      break;
    }
    case "Locksmith":
      note(`Locked room ${target}.`);
      break;
    case "Maid":
    case "Window Cleaner": {
      const floor = p.role === "Maid";
      const count = active.filter((player) => (floor ? floorOf : columnOf)(player.room) === target).length;
      note(`${floor ? "Floor" : "Column"} ${target} · ${count} survivor${count === 1 ? "" : "s"}.`);
      break;
    }
    case "Detective":
    case "Assistant": {
      const other = players[target];
      const clue = `${other.name} is on floor ${floorOf(other.room)}.`;
      note(clue);
      if (p.role === "Assistant") killer.clues.unshift(`Night ${day} · Assistant · ${clue}`);
      break;
    }
    case "Witness": {
      const home = floorOf(killer.room);
      const direction = home === target ? "on this floor" : home > target ? "higher" : "lower";
      note(
        !killer.choice || floorOf(killer.choice) !== target
          ? `Floor ${target} · No attack here.`
          : `Floor ${target} · The murderer lives ${direction}.`,
      );
      break;
    }
  }
}

export function dawn(players: Player[], marks: Mark[]) {
  const killer = players.find((p) => p.role === "Murderer")!;
  const target = killer.choice;
  const lock = players.find((p) => p.role === "Locksmith" && !p.out);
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
