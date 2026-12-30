import { Fragment } from "react";
import { Check, KeyRound, Skull, DoorOpen, Vote } from "lucide-react";
import { DAYS, hotelFloors } from "../../../convex/lib/hotelMurder";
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
  const count = room.setup.floors;
  const floors = hotelFloors(count);
  const day = room.phase === "day";
  return (
    <div
      className="mx-auto w-full self-center rounded-lg border-4 border-double border-(--hotel-gilt) bg-(--hotel-felt) p-1.5 text-(--hotel-paper) shadow-lg"
      style={{ maxWidth: `clamp(20rem, ${350 / count}dvh, 33rem)` }}
    >
      <div className="flex items-center justify-center gap-3 py-1.5 text-(--hotel-brass)">
        <span className="h-px flex-1 bg-current" />
        <span className="font-serif text-lg font-bold tracking-[.13em]">HOTEL MURDER</span>
        <span className="h-px flex-1 bg-current" />
      </div>
      <div
        role="group"
        aria-label="Hotel rooms"
        className="grid grid-cols-[2rem_repeat(3,minmax(0,1fr))] gap-1 border border-(--hotel-gilt) bg-(--hotel-ebony) p-1 sm:grid-cols-[2.6rem_repeat(3,minmax(0,1fr))]"
      >
        {floors.map((floor, i) => (
          <Fragment key={floor[0]}>
            <div className="grid place-content-center border border-(--hotel-gilt)/50 bg-(--hotel-felt) text-center text-(--hotel-paper)">
              <span className="text-[.55rem] tracking-widest">FL</span>
              <strong className="font-serif text-lg leading-none">{count - i}</strong>
            </div>
            {floor.map((n) => {
              const mark = room.marks.find((m) => m.room === n);
              const Stamp = mark?.kind === "vote" ? Vote : mark?.kind === "empty" ? DoorOpen : Skull;
              const label = mark?.kind === "vote" ? "Voted out" : mark?.kind === "empty" ? "Empty" : "Murder";
              const own = room.phase !== "finished" && room.me?.room === n;
              const selected = choice === n;
              const occupant = room.roster.find((p) => p.reveal?.room === n);
              const className =
                "relative min-h-12 min-w-0 overflow-hidden rounded-sm border border-(--hotel-gilt)/70 bg-(--hotel-ebony) text-center text-(--hotel-paper)";
              const content = (
                <>
                  <div className={mark ? "opacity-10 grayscale" : "opacity-70"}>
                    <Bedroom number={n} day={day} />
                  </div>
                  <span className="absolute top-0 left-1/2 -translate-x-1/2 rounded-b-md border-x border-b border-(--hotel-gilt) bg-(--hotel-ebony) px-1.5 font-serif text-base leading-6 font-bold tabular-nums sm:text-xl">
                    {n}
                  </span>
                  {mark && (
                    <span className="absolute inset-x-0 top-6 sm:top-7 flex items-center justify-center">
                      <span
                        className={`flex items-center gap-1 rounded px-1 text-xs font-bold ${mark.kind === "murder" ? "bg-(--hotel-felt)" : mark.kind === "vote" ? "bg-(--hotel-copper)" : "bg-(--hotel-teal)"}`}
                      >
                        <Stamp size={13} />
                        {label}
                      </span>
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
                  aria-label={mark ? `${n}, ${label}` : own ? `${n}, your room` : String(n)}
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
          </Fragment>
        ))}
      </div>
      <div
        className="mt-1 flex items-center justify-around border border-(--hotel-gilt) bg-(--hotel-ebony) px-2 py-1.5 text-(--hotel-brass)"
        aria-label="Day track"
      >
        <span className="text-xs font-bold tracking-widest">DAY</span>
        {Array.from({ length: DAYS }, (_, i) => (
          <span
            key={i}
            aria-current={room.day === i + 1 ? "step" : undefined}
            className="grid size-7 place-items-center rounded-full border border-(--hotel-gilt) font-serif font-bold aria-[current=step]:bg-(--hotel-brass) aria-[current=step]:text-(--hotel-ebony)"
          >
            {["I", "II", "III", "IV"][i]}
          </span>
        ))}
      </div>
    </div>
  );
}
