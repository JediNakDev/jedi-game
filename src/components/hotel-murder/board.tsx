import { Fragment } from "react";
import { Check, KeyRound, DoorOpen, Vote } from "lucide-react";
import { DAYS, hotelFloors } from "../../../convex/lib/hotelMurder";
import type { Room } from "./app";

// A chalk outline and a strip of evidence tape, sized to stay legible on a phone.
function CrimeScene() {
  return (
    <svg aria-hidden viewBox="0 0 40 48" className="w-full">
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
        transform="rotate(76 20 20)"
      >
        <circle cx="20" cy="6" r="4" />
        <path d="M15 11h10l7 6-2 9-4-1 1-6-3-2v7l6 11-4 2-7-10-3 11-5-1 4-15v-5l-5 3-8-5 2-4 6 3z" />
      </g>
      <path fill="var(--hotel-brass)" d="M3 12 8 1l5 11z" />
      <path stroke="var(--hotel-ebony)" strokeWidth="1.6" d="M8 5v5" />
      <path stroke="var(--hotel-brass)" strokeWidth="5" d="m1 44 38-6" />
      <path stroke="var(--hotel-ebony)" strokeWidth="3" strokeDasharray="3 3" d="m1 44 38-6" />
    </svg>
  );
}

const markers = {
  murder: { label: "Murder", Icon: CrimeScene, color: "bg-(--hotel-crime)" },
  empty: { label: "Empty", Icon: DoorOpen, color: "bg-(--hotel-teal)" },
  vote: { label: "Voted out", Icon: Vote, color: "bg-(--hotel-dusk)" },
};

type BoardProps = {
  room: Room;
  options?: number[];
  choice?: number;
  choose?: (n: number) => void;
};

export function HotelBoard({ room, options, choice, choose }: BoardProps) {
  const count = room.setup.floors;
  const floors = hotelFloors(count);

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
              const marker = mark && markers[mark.kind];
              const own = room.phase !== "finished" && room.me?.room === n;
              const selected = choice === n;
              const occupant = room.roster.find((p) => p.reveal?.room === n);
              const className = `relative min-w-0 overflow-hidden rounded-sm border text-center text-(--hotel-paper) ${marker?.color ?? "bg-(--hotel-ebony)"} ${selected ? "border-(--hotel-brass) ring-2 ring-inset ring-(--hotel-brass)" : "border-(--hotel-gilt)/60"}`;
              const content = (
                <>
                  <span className="relative flex min-h-12 w-full aspect-[5/3] items-center justify-center gap-1 px-1">
                    {marker ? (
                      <>
                        <span
                          aria-hidden
                          className="flex w-[34%] max-w-10 shrink-0 justify-center [&>svg]:size-full"
                        >
                          <marker.Icon />
                        </span>
                        <span className="flex flex-col items-center">
                          <span className="font-serif text-base leading-tight font-bold tabular-nums sm:text-lg">
                            {n}
                          </span>
                          <span className="text-[.6875rem] leading-tight font-semibold sm:text-xs">
                            {marker.label}
                          </span>
                        </span>
                      </>
                    ) : (
                      <span className="font-serif text-2xl font-semibold tabular-nums sm:text-3xl">{n}</span>
                    )}
                    {own && (
                      <KeyRound
                        aria-label="Your room"
                        className="absolute top-0.5 left-0.5 size-3 text-(--hotel-brass) sm:size-4"
                      />
                    )}
                    {selected && (
                      <Check
                        aria-hidden
                        className="absolute right-0.5 bottom-0.5 size-4 rounded-full bg-(--hotel-brass) text-(--hotel-ebony)"
                      />
                    )}
                  </span>
                  {occupant && (
                    <span className="block border-t border-(--hotel-gilt)/50 bg-(--hotel-ebony) px-1 py-1 text-xs font-semibold wrap-anywhere sm:text-sm">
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
                  aria-label={marker ? `${n}, ${marker.label}` : own ? `${n}, your room` : String(n)}
                  onClick={() => choose(n)}
                  className={
                    className +
                    " enabled:cursor-pointer enabled:hover:ring-2 enabled:hover:ring-inset focus-visible:outline-2 focus-visible:outline-(--hotel-brass)"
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
