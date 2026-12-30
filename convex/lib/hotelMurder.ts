export const MIN_PLAYERS = 4;
export const MAX_PLAYERS = 12;
export const MIN_SECONDS = 10;
export const MAX_SECONDS = 600;
export const lastDay = (players: number) => Math.ceil(players / 2);

export const roles = {
  Murderer: { action: "Attack", hint: "Choose a room to attack. Keep your identity secret and avoid eviction." },
  Detective: { action: "Investigate", hint: "Find out who stays in a room and whether they’re the murderer." },
  Doctor: {
    action: "Protect",
    hint: "Guard one room, even your own. You can’t guard the same room two nights in a row.",
  },
  Guest: {
    action: "Peek",
    hint: "Check the register to learn who stays in a room. Compare stories in the morning.",
  },
};

export type Role = keyof typeof roles;

export function canVisit(role: Role, own: number, target: number, lastGuard?: number) {
  return role === "Doctor" ? target !== lastGuard : target !== own;
}

/** Top floor first, with one floor per player. */
export function hotelFloors(count: number) {
  return Array.from({ length: count }, (_, i) => {
    const base = (count - i) * 100;
    return [base + 1, base + 2, base + 3];
  });
}

/** Rooms and roles are dealt independently. Never sort the public roster by either. */
export function deal(count: number) {
  function shuffle<T>(items: T[]) {
    for (let i = items.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [items[i], items[j]] = [items[j], items[i]];
    }
    return items;
  }
  const deck = shuffle<Role>(["Murderer", "Detective", "Doctor", ...Array<Role>(count - 3).fill("Guest")]);
  // Only occupied rooms are targets. Keep the same number of choices as players.
  const rooms = shuffle(hotelFloors(count).map((floor) => floor[Math.floor(Math.random() * floor.length)]));
  return deck.map((role, i) => ({ role, room: rooms[i] }));
}

type Player = {
  name: string;
  role: Role;
  room: number;
  out: boolean;
  choice?: number;
  lastGuard?: number;
  clues: string[];
};

/** Resolve simultaneous actions before removing anyone. Targets are room numbers at night and roster positions by day. */
export function resolve(players: Player[], night: boolean, day: number) {
  const active = players.filter((p) => !p.out);
  const killer = active.find((p) => p.role === "Murderer")!;
  let news: string;
  if (night) {
    const doctor = active.find((p) => p.role === "Doctor");
    if (doctor) doctor.lastGuard = doctor.choice;
    for (const p of active) {
      if (p.choice === undefined || (p.role !== "Guest" && p.role !== "Detective")) continue;
      const target = active.find((other) => other.room === p.choice)!;
      const verdict = p.role === "Guest" ? "" : target === killer ? " The murderer!" : " Innocent.";
      p.clues.unshift(`Room ${target.room} belongs to ${target.name}.${verdict}`);
    }
    const victim = active.find((p) => p.room === killer.choice);
    if (victim && doctor?.choice !== victim.room) {
      victim.out = true;
      news = `${victim.name} was murdered in room ${victim.room}.`;
    } else {
      news = victim ? "The doctor stopped an attack. Everyone survived." : "A quiet night. Everyone survived.";
    }
  } else {
    const votes = players.map((_, i) => active.filter((p) => p.choice === i).length);
    const most = Math.max(...votes);
    if (!most) news = "No votes. Nobody was evicted.";
    else if (votes.indexOf(most) !== votes.lastIndexOf(most)) news = "The vote was tied. Nobody was evicted.";
    else {
      const evicted = players[votes.indexOf(most)];
      evicted.out = true;
      news = `${evicted.name} was evicted with ${most} vote${most === 1 ? "" : "s"}.`;
    }
  }
  for (const p of players) delete p.choice;
  const ending = killer.out
    ? "caught"
    : players.filter((p) => !p.out).length <= 2
      ? "alone"
      : !night && day >= lastDay(players.length)
        ? "escaped"
        : undefined;
  return { news, ending } as const;
}
