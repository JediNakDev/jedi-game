import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useMutation } from "convex/react";
import { Crown, Eye, EyeOff, Flower2, House, Lamp, Moon, Sun, BadgeCheck } from "lucide-react";
import { api } from "../../../convex/_generated/api";
import { ROUNDS, houses } from "../../../convex/lib/velvetCoup";
import { wolfCount, wolfHints } from "../../../convex/lib/werewolf";
import { Button } from "@/components/ui/button";
import { Confetti } from "@/components/confetti";
import { play } from "@/lib/sound";
import type { Room } from "./app";
import { Clock } from "./game";
import { useAction } from "./use-action";

type Party = NonNullable<Room["party"]>;
const crests = [Crown, Lamp, Flower2];
const rewards = ["3 seals", "4 if alone, otherwise 1", "2 plus 1 per other Rose, up to 4"];

export function PartyArt({ wolf }: { wolf: boolean }) {
  if (!wolf)
    return (
      <div aria-hidden className="flex justify-center py-10 sm:py-16">
        {crests.map((Icon, i) => (
          <div
            key={i}
            style={{
              transform: `translateY(${i === 1 ? 0 : 14}px) rotate(${(i - 1) * 16}deg)`,
              background: ["var(--hotel-rose)", "var(--hotel-teal)", "var(--hotel-dusk)"][i],
            }}
            className="grid aspect-[2/3] w-[26%] place-items-center rounded-xl border-4 border-(--hotel-brass) p-1 shadow-xl"
          >
            <div className="flex h-full w-full flex-col items-center justify-evenly rounded-lg border border-(--hotel-paper) text-(--hotel-paper)">
              <span>✦</span>
              <Icon className="size-1/2" strokeWidth={1.4} />
              <strong className="text-xs sm:text-base">{houses[i]}</strong>
            </div>
          </div>
        ))}
      </div>
    );
  return (
    <svg aria-hidden viewBox="0 0 420 235" className="w-full">
      <circle cx="210" cy="112" r="86" fill="var(--hotel-brass)" />
      <path fill="var(--wolf-pine)" d="M0 144 86 80l70 69 74-54 52 32 66-70 72 84v94H0Z" />
      <g fill="var(--wolf-sky)">
        {Array.from({ length: 11 }, (_, i) => (
          <path
            key={i}
            transform={`translate(${i * 42} ${148 + ((i * 37) % 50)})`}
            d="M0-76 22-30H12L34 4H17L46 45H-46L-17 4H-34L-12-30H-22Z"
          />
        ))}
      </g>
      <g transform="translate(210 131)">
        <path fill="var(--hotel-night)" d="m-65-79 38 28h54l38-28-9 60 13 24-31 20L0 54l-38-29L-69 5l13-24Z" />
        <path
          fill="var(--hotel-dusk)"
          d="m-53-56 31 18-10 21Zm106 0L22-38l10 21ZM-47-7l31 17L0 45l16-35L47-7 34 22 0 54l-34-32Z"
        />
        <path fill="var(--hotel-brass)" d="m-35-15 25 9-13 3Zm70 0L10-6l13 3Z" />
        <path fill="var(--hotel-paper)" d="M-10 28h20L0 38Z" />
      </g>
      <path fill="var(--hotel-teal)" d="M0 198q105-32 210 6 130-36 210 3v28H0Z" />
      {[59, 129, 246, 310].map((x, i) => (
        <g key={x} transform={`translate(${x} ${188 + (i % 2) * 12})`} fill="var(--hotel-night)">
          <path d="M0 0h38v30H0zM-7 2l26-24L45 2Z" />
          <path fill="var(--hotel-brass)" d="M6 9h8v9H6zm19 0h8v9h-8z" />
        </g>
      ))}
    </svg>
  );
}

export function PartyRules({ wolf }: { wolf: boolean }) {
  return (
    <>
      {wolf ? (
        <>
          <p>
            The village has one wolf per four players, one Seer and one Herbalist. Everyone else is a Villager.
          </p>
          {Object.entries(wolfHints).map(([role, hint]) => (
            <p key={role}>
              <strong>{role}.</strong> {hint}
            </p>
          ))}
          <p>
            By day, discuss and vote. The player with the most votes is banished. Ties spare everyone. Once out,
            stay quiet.
          </p>
          <p>
            The village wins when the last wolf falls. Wolves win when they equal or outnumber the rest. After one
            day per starting player, an unresolved game is a draw.
          </p>
        </>
      ) : (
        <>
          <p>
            Win the most seals in {ROUNDS} rounds. Each round you get a new secret house. You may claim any house.
            Multiple players can belong to the same one.
          </p>
          {houses.map((house, i) => (
            <p key={house}>
              <strong>{house}.</strong> {rewards[i]}.
            </p>
          ))}
          <p>
            After claims are public, challenge one rival or pass. Catch a bluff for 2 extra seals. A false
            accusation costs 1, down to zero. Exposed bluffs score nothing for their claim and don’t count toward
            house totals.
          </p>
          <p>Tied leaders draw. Each round’s score change includes the challenge bonus or penalty.</p>
        </>
      )}
      <p>Each choice is final. When the timer runs out, missing actions are skipped.</p>
    </>
  );
}

export function PartyMatch({ room, party, token }: { room: Room; party: Party; token?: string }) {
  const reopen = useMutation(api.hotelMurder.reopen);
  const { busy, run, alert } = useAction();
  const [hidden, setHidden] = useState(false);
  const first = room.phase === "night";
  const finished = room.phase === "finished";
  const last = useRef(room.turn);
  useEffect(() => {
    if (!token && last.current !== room.turn) play(first ? "start" : "check");
    last.current = room.turn;
  }, [room.turn, first, token]);
  const wolf = party.kind === "werewolf";
  const count = party.rows.length;
  const alive = wolf ? party.rows.filter((p) => !p.out).length : count;
  const title = wolf
    ? `${first ? "Night" : "Day"} ${room.day} of ${count}`
    : `${first ? "Claim" : "Challenge"} · ${room.day}/${ROUNDS}`;
  const prompt = wolf
    ? first
      ? "Stay quiet and act on your phone."
      : "Discuss the night, then vote to banish someone."
    : first
      ? "Claim a house on your phone. Bluff if you dare."
      : "Challenge a rival’s claim or pass.";
  const result = wolf
    ? party.winner === "Draw"
      ? "It’s a draw"
      : party.winner === "Pack"
        ? "The pack wins!"
        : "The village wins!"
    : party.winners?.length === 1
      ? party.rows[party.winners[0]].name + " wins!"
      : party.winners?.map((i) => party.rows[i].name).join(", ") + " tied for first.";
  const me = party.private;
  const out = wolf && party.rows[room.seat]?.out;
  const color = wolf ? "var(--wolf-sky)" : "var(--court-plum)";
  const onPhone = !!token && !!me && !finished;
  const Icon = wolf ? (first ? Moon : Sun) : Crown;
  return (
    <div
      className={
        onPhone ? "mx-auto grid w-full max-w-md gap-4" : "grid gap-6 md:grid-cols-[2fr_3fr] md:items-start"
      }
    >
      {finished && !token && <Confetti />}
      <div className="grid min-w-0 gap-4">
        {onPhone ? (
          <div className="flex items-center justify-between text-xl font-bold">
            <span>{title}</span>
            <Clock key={room.turn} deadline={room.deadline!} />
          </div>
        ) : (
          <section style={{ background: color }} className="overflow-hidden rounded-3xl text-(--hotel-paper)">
            <div className="grid gap-2 px-6 pt-6">
              <h2 className="flex items-center gap-2 text-3xl font-extrabold wrap-anywhere">
                <Icon className="shrink-0" />
                {finished ? result : title}
              </h2>
              {!finished && (
                <>
                  <div className="text-6xl text-(--hotel-brass)">
                    <Clock key={room.turn} deadline={room.deadline!} />
                  </div>
                  <p className="text-lg font-semibold">{prompt}</p>
                </>
              )}
            </div>
            <PartyArt wolf={wolf} />
          </section>
        )}
        {room.news[0] && (
          <p role="status" className="text-lg font-bold wrap-anywhere">
            {room.news[0]}
          </p>
        )}
        {!finished && (
          <p className="font-semibold text-muted-foreground">
            {room.submitted} of {alive} locked in
            {wolf ? ` · ${wolfCount(count)} starting ${count >= 8 ? "wolves" : "wolf"}` : ""}
          </p>
        )}
        {!me && token && !finished && <p>You’re watching. Join when the next game opens.</p>}
        {finished && !token && (
          <Button className="h-12 text-lg" disabled={busy} onClick={() => run(() => reopen({ code: room.code }))}>
            Play again
          </Button>
        )}
        {alert}
        {finished && me && (
          <Link href="/history" className="font-bold underline">
            Your matches
          </Link>
        )}
      </div>
      {onPhone && !out && (
        <>
          <button
            type="button"
            aria-expanded={!hidden}
            onClick={() => setHidden(!hidden)}
            style={{ background: color }}
            className="flex items-center justify-between gap-2 rounded-2xl p-4 text-left text-(--hotel-paper)"
          >
            {hidden ? (
              <>
                <strong>Show private card</strong>
                <Eye />
              </>
            ) : (
              <>
                <span className="min-w-0">
                  <span className="block truncate">{room.roster[room.seat].name}</span>
                  <strong className="text-2xl text-(--hotel-brass)">{me.card}</strong>
                </span>
                <EyeOff />
              </>
            )}
          </button>
          {!hidden && <PartyActions key={room.turn} token={token} room={room} me={me} claiming={!wolf && first} />}
        </>
      )}
      {out && onPhone && <p>You’re out. Keep your clues secret and follow the village on the host screen.</p>}
      {(!onPhone || out || !wolf) && (
        <ul aria-label={wolf ? "Village" : "Court standings"} className="grid gap-2 sm:grid-cols-2">
          {party.rows.map((p, i) => {
            const Crest = "claim" in p && p.claim ? crests[houses.indexOf(p.claim)] : wolf ? House : BadgeCheck;
            return (
              <li key={p.name} className="flex min-w-0 items-center gap-3 rounded-xl border bg-card p-4">
                <Crest className={`size-7 shrink-0 ${wolf ? "text-(--wolf-pine)" : "text-(--court-gold)"}`} />
                <div className="grid min-w-0 gap-1 wrap-anywhere">
                  <strong
                    className={"text-lg " + ("out" in p && p.out ? "text-muted-foreground line-through" : "")}
                  >
                    {p.name}
                    {i === room.seat ? " (you)" : ""}
                  </strong>
                  {"score" in p ? (
                    <>
                      <span className="font-bold">
                        {p.score} seals{p.claim ? " · " + p.claim : !first && !finished ? " · No claim" : ""}
                      </span>
                      {p.report && (
                        <span className="text-sm text-muted-foreground">
                          Round {finished ? room.day : room.day - 1} · {p.report}
                        </span>
                      )}
                    </>
                  ) : p.out ? (
                    <span>Out</span>
                  ) : null}
                  {p.reveal && (
                    <span>
                      {wolf ? "" : "Final card · "}
                      {p.reveal}
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function PartyActions({
  room,
  me,
  token,
  claiming,
}: {
  room: Room;
  me: NonNullable<Party["private"]>;
  token: string;
  claiming: boolean;
}) {
  const act = useMutation(api.hotelMurder.act);
  const { busy, run, alert } = useAction();
  const [choice, setChoice] = useState<number>();
  if (me.choice !== undefined)
    return (
      <p role="status" className="font-bold wrap-anywhere">
        Locked in · {me.options.find((o) => o.target === me.choice)?.label}
      </p>
    );
  return (
    <>
      {me.notes.map((note, i) => (
        <p key={i} className="rounded-lg bg-card p-3 font-bold wrap-anywhere">
          {note}
        </p>
      ))}
      <p>{me.prompt}</p>
      <div className={claiming ? "grid gap-2" : "grid grid-cols-2 gap-2"}>
        {me.options.map(({ target, label }) => {
          const Crest = crests[target];
          return (
            <Button
              key={target}
              variant={target === choice ? "default" : "outline"}
              aria-pressed={target === choice}
              disabled={busy}
              className="h-auto min-h-12 min-w-0 py-2 whitespace-normal wrap-anywhere"
              onClick={() => {
                play("tap");
                setChoice(target);
              }}
            >
              {claiming ? (
                <>
                  <Crest className="size-5" />
                  <strong>{label}</strong>
                  <span className="ml-auto max-w-44 text-right">{rewards[target]}</span>
                </>
              ) : (
                label
              )}
            </Button>
          );
        })}
      </div>
      <Button
        className="h-12 text-base"
        disabled={busy || choice === undefined}
        onClick={() =>
          choice !== undefined &&
          run(async () => {
            await act({ code: room.code, token, turn: room.turn, target: choice });
            play("submit");
          })
        }
      >
        Lock in
      </Button>
      {alert}
    </>
  );
}
