import { Check, KeyRound, LockKeyhole } from "lucide-react";
import { hotelFloors } from "../../../convex/lib/hotelMurder";
import type { Room } from "./app";

const ink = "var(--hotel-night)";
const brass = "var(--hotel-brass)";
const paper = "var(--hotel-paper)";
const rose = "var(--hotel-rose)";
const teal = "var(--hotel-teal)";
const plum = "var(--hotel-dusk)";

// A cutaway bedroom. Its decor depends only on the room number, never the occupant.
function Bedroom({ number, day }: { number: number; day: boolean }) {
  const wall = [teal, rose, plum, "var(--hotel-copper)"][number % 4];
  return (
    <svg viewBox="0 0 180 108" aria-hidden className="block w-full">
      <path fill={wall} d="M0 0h180v108H0z" />
      {Array.from({ length: 18 }, (_, i) => (
        <path key={i} fill={paper} opacity=".09" d={`M${i * 10} 0h4v92h-4z`} />
      ))}
      <path fill={ink} opacity=".38" d="M0 0h180v7H0zM0 0l9 7v81l-9 10zM180 0l-9 7v81l9 10z" />
      <path fill={ink} d="M0 85h180v23H0z" />
      <path fill={brass} opacity=".48" d="M0 88h180v20H0z" />
      <path fill={wall} stroke={brass} strokeWidth="1.7" d="M34 92h112l14 12H20z" />
      <g transform={number % 2 === 0 ? "translate(180 0) scale(-1 1)" : undefined}>
        <path fill={day ? "var(--hotel-sky)" : ink} stroke={brass} strokeWidth="3" d="M17 21h42v48H17z" />
        <circle fill={paper} cx="46" cy="34" r="6" />
        <path stroke={paper} strokeWidth="2" d="M38 20v49M16 45h44" />
        <path fill={ink} opacity=".4" d="M13 17h52L53 48l9 26H47l5-26zM13 17l9 31-7 26h15l-6-26 10-31z" />
        <path fill={brass} d="M12 16h52v3H12zM14 72h49v3H14z" />
        <path fill={ink} d="M93 91V60q0-6 7-6h57V42q0-6 6-6t6 6v52h-6V87H99v7h-6z" />
        <path fill={paper} d="M97 62h67v19H97zM134 61q-1-10 4-10h19q4 1 4 10z" />
        <path fill={brass} d="M92 64q0-4 5-4h43v20H92z" />
        <path fill={wall} d="M126 60h5v20h-5z" />
        <path fill={ink} d="M66 74h23v17H66zM76 52h3v23h-3z" />
        <path fill={brass} d="M71 48h13l5 14H66zM75 78h5v2h-5z" />
        <path fill={paper} opacity=".22" d="M67 62h21l10 10H57z" />
        <path fill={ink} stroke={brass} strokeWidth="2" d="M126 14h29v21h-29z" />
        <path fill={paper} d="m128 33 8-10 5 5 4-4 8 9z" />
        <circle cx="145" cy="20" r="3" fill={brass} />
        <path fill={ink} d="M33 81v-4q0-3 4-3h9q4 0 4 3v4h-3v-4H36v4z" />
        <rect x="26" y="80" width="31" height="17" rx="3" fill={ink} />
        <path stroke={brass} strokeWidth="2" d="M33 80v17m17-17v17" />
      </g>
    </svg>
  );
}

type BoardProps = {
  room: Room;
  options?: number[];
  choice?: number;
  choose?: (n: number) => void;
};

export function HotelBoard({ room, options, choice, choose }: BoardProps) {
  const count = room.roster.length;
  // Already-running games from the original layout have consecutive 100-series numbers.
  const legacy = room.rooms.every((n) => n < 200);
  const numbers = legacy ? Array.from({ length: count }, (_, i) => 101 + i) : hotelFloors(count).flat();
  const day = room.phase === "day";
  return (
    <div
      className="mx-auto w-full max-w-lg self-center"
      style={{ maxWidth: `clamp(19rem, ${310 / count}dvh, 32rem)` }}
    >
      <div aria-hidden className="flex items-end justify-center gap-1 text-(--hotel-brass)">
        <div className="h-4 w-1/4 rounded-tl-3xl border-t-4 border-current bg-(--hotel-rose)" />
        <div className="rounded-t-lg border-x-4 border-t-4 border-current bg-(--hotel-night) px-5 py-1 text-center text-sm font-black tracking-[.22em] sm:text-lg">
          HOTEL
        </div>
        <div className="h-4 w-1/4 rounded-tr-3xl border-t-4 border-current bg-(--hotel-rose)" />
      </div>
      <div
        role="group"
        aria-label="Hotel rooms"
        className="grid grid-cols-3 gap-1 rounded-md border-x-4 border-b-8 border-(--hotel-rose) bg-(--hotel-night) p-1.5 shadow-lg"
      >
        {numbers.map((n) => {
          const closed = !room.rooms.includes(n);
          if (closed && !legacy && !room.checkedOut.includes(n)) {
            return (
              <div
                key={n}
                aria-label={`Room ${n}, vacant`}
                className="relative grid min-h-12 place-items-center overflow-hidden rounded-sm bg-(--hotel-dusk)/30 text-(--hotel-paper)/65"
              >
                <div aria-hidden className="absolute inset-x-0 bottom-0 h-1/6 border-t-2 border-(--hotel-brass)/15 bg-(--hotel-night)/50" />
                <div className="relative mt-auto grid h-5/6 w-2/5 place-items-center border-2 border-b-0 border-(--hotel-dusk) bg-(--hotel-night) pb-2 text-xs font-bold tabular-nums">
                  {n}
                  <span className="absolute right-1 bottom-1/4 size-1 rounded-full bg-(--hotel-brass)/60" />
                </div>
              </div>
            );
          }
          const own = choose && room.me?.room === n;
          const selected = choice === n;
          const occupant = room.roster.find((p) => p.reveal?.room === n);
          const className = "relative min-h-12 min-w-0 overflow-hidden rounded-sm text-center text-(--hotel-paper)";
          const content = (
            <>
              <div className={closed ? "opacity-25 grayscale" : ""}>
                <Bedroom number={n} day={day} />
              </div>
              <span className="absolute top-0 left-1/2 -translate-x-1/2 rounded-b-md border-x-2 border-b-2 border-(--hotel-brass) bg-(--hotel-night) px-1.5 text-sm font-extrabold tabular-nums sm:text-base">
                {n}
              </span>
              {closed && (
                <span className="absolute inset-0 flex items-center justify-center gap-1 pt-3 text-xs font-bold sm:text-base">
                  <LockKeyhole size={14} />
                  Out
                </span>
              )}
              {own && (
                <span className="absolute bottom-0 left-0 flex items-center gap-1 rounded-tr-md bg-(--hotel-brass) px-1 text-xs font-bold text-(--hotel-night)">
                  <KeyRound size={12} />
                  You
                </span>
              )}
              {selected && (
                <span className="absolute inset-0 grid place-items-center border-4 border-(--hotel-brass) bg-(--hotel-night)/30">
                  <Check className="size-7 rounded-full bg-(--hotel-brass) p-1 text-(--hotel-night)" />
                </span>
              )}
              {occupant && (
                <span className="block py-1 text-xs font-semibold wrap-anywhere sm:text-sm">
                  {occupant.name} · {occupant.reveal?.role}
                </span>
              )}
            </>
          );
          return choose ? (
            <button
              key={n}
              type="button"
              disabled={!options?.includes(n)}
              aria-pressed={selected}
              aria-label={own ? `${n}, your room` : String(n)}
              onClick={() => choose(n)}
              className={
                className +
                " enabled:cursor-pointer enabled:hover:ring-2 enabled:hover:ring-inset focus-visible:outline-2 focus-visible:outline-(--hotel-brass) disabled:saturate-50"
              }
            >
              {content}
            </button>
          ) : (
            <div key={n} className={className}>
              {content}
            </div>
          );
        })}
      </div>
    </div>
  );
}
