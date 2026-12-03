"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { play } from "@/lib/sound";
import { INCREMENT_PRESETS, MAX_INCREMENT, MAX_MINUTES, MINUTE_PRESETS, type ClockSetting } from "./variants";

/**
 * One row of presets plus Custom. Picking Custom shows a number box; the
 * value counts once it is a whole number in range.
 */
function PresetRow({
  label,
  unit,
  presets,
  format,
  value,
  min,
  max,
  disabled,
  onChange,
}: {
  label: string;
  unit: string;
  presets: number[];
  format: (n: number) => string;
  value: number;
  min: number;
  max: number;
  disabled?: boolean;
  onChange: (n: number) => void;
}) {
  const [custom, setCustom] = useState(() => !presets.includes(value));
  const [text, setText] = useState(String(value));
  const id = `clock-${label.toLowerCase().replace(/\W+/g, "-")}`;

  const choose = (n: number | null) => {
    play("tap");
    if (n === null) {
      setCustom(true);
      setText(String(value));
      return;
    }
    setCustom(false);
    onChange(n);
  };

  const option = (selected: boolean) =>
    cn(
      "h-11 min-w-12 rounded-xl px-3.5 text-base font-bold tabular-nums transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring disabled:opacity-60",
      selected
        ? "bg-primary text-primary-foreground shadow-[inset_0_-3px_0_rgb(0_0_0/0.25)]"
        : "bg-muted text-foreground hover:bg-accent",
    );

  return (
    <fieldset className="flex flex-col gap-2" disabled={disabled}>
      <legend className="mb-2 text-sm font-semibold">{label}</legend>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={label}>
        {presets.map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={!custom && value === n}
            className={option(!custom && value === n)}
            onClick={() => choose(n)}
          >
            {format(n)}
          </button>
        ))}
        <button
          type="button"
          role="radio"
          aria-checked={custom}
          className={option(custom)}
          onClick={() => choose(null)}
        >
          Custom
        </button>
      </div>
      {custom ? (
        <div className="anim-rise flex items-center gap-2">
          <Input
            id={id}
            type="number"
            inputMode="numeric"
            min={min}
            max={max}
            step={1}
            value={text}
            autoFocus
            aria-label={`${label}, ${unit}`}
            onChange={(e) => {
              setText(e.target.value);
              const n = Number(e.target.value);
              if (e.target.value !== "" && Number.isInteger(n) && n >= min && n <= max) onChange(n);
            }}
            className="h-11 w-24 text-base font-bold tabular-nums md:text-base"
          />
          <label htmlFor={id} className="text-sm text-muted-foreground">
            {unit} ({min}–{max})
          </label>
        </div>
      ) : null}
    </fieldset>
  );
}

/** Time control: 10, 5, 3 or custom minutes, plus +10, +5, none or custom seconds a move. */
export function ClockPicker({
  value,
  onChange,
  disabled,
}: {
  value: ClockSetting;
  onChange: (value: ClockSetting) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex flex-col gap-4">
      <PresetRow
        label="Minutes each"
        unit="minutes"
        presets={MINUTE_PRESETS}
        format={String}
        value={value.initialMs / 60_000}
        min={1}
        max={MAX_MINUTES}
        disabled={disabled}
        onChange={(n) => onChange({ ...value, initialMs: n * 60_000 })}
      />
      <PresetRow
        label="Seconds added per move"
        unit="seconds"
        presets={INCREMENT_PRESETS}
        format={(n) => (n ? `+${n}` : "–")}
        value={value.incrementMs / 1000}
        min={0}
        max={MAX_INCREMENT}
        disabled={disabled}
        onChange={(n) => onChange({ ...value, incrementMs: n * 1000 })}
      />
    </div>
  );
}
