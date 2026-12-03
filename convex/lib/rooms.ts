// Room codes, shared by every game and by the browser.

/** Room codes skip look-alikes (0/O, 1/I). */
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** A random room code, like "K7QXM". The browser picks one up front to open the room right away. */
export function newRoomCode() {
  return Array.from({ length: 5 }, () => CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)]).join("");
}

export const isRoomCode = (code: string) => code.length === 5 && [...code].every((c) => CODE_ALPHABET.includes(c));
