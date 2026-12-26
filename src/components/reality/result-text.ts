import type { Room } from "./screen";

const PLACES = ["", "1st", "2nd", "3rd", "4th", "5th"];

/** How a player did in the round that just ended, or null if they weren't in it. */
export function resultText(room: Room, padId: string) {
  const mine = room.results.find((r) => r.padId === padId);
  if (!mine) return null;
  const best = mine.newBest ? " That's a new best." : "";
  if (room.results.length === 1) return { title: `You scored ${mine.score}`, hint: best.trim() || "Nice game." };
  const tied = room.results.filter((r) => r.place === mine.place).length > 1;
  const title = tied ? `Tied for ${PLACES[mine.place]}` : mine.place === 1 ? "You won!" : `${PLACES[mine.place]} place`;
  return { title, hint: `You scored ${mine.score}.${best}` };
}
