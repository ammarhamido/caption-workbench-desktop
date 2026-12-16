import { useEffect, useId, useState } from "react";
import { ChoiceSelect } from "@/client/components/Fields";
import { Input } from "@/client/components/ui/input";
import { PALETTE, normalizeHexColor, resolveColorHex, type PaletteColor, type SubtitleColor } from "@/server/subtitles/tools";

type ColorChoice = PaletteColor | "custom";

const COLOR_CHOICES: readonly { value: ColorChoice; label: string }[] = [
  { value: "none", label: "None (unchanged)" },
  { value: "yellow", label: "Yellow" },
  { value: "white", label: "White" },
  { value: "cyan", label: "Cyan" },
  { value: "green", label: "Green" },
  { value: "pink", label: "Pink" },
  { value: "orange", label: "Orange" },
  { value: "custom", label: "Custom Hex…" },
];

function toChoice(color: SubtitleColor): ColorChoice {
  return color in PALETTE ? (color as PaletteColor) : "custom";
}

/** Color selector supporting the 7 preset palette choices plus a Custom Hex picker. */
export function ColorField({
  label,
  value,
  onChange,
  testId,
  defaultCustomHex = "#ffff00",
}: {
  label: string;
  value: SubtitleColor;
  onChange: (next: SubtitleColor) => void;
  testId: string;
  defaultCustomHex?: `#${string}`;
}) {
  const hexInputId = useId();
  const choice = toChoice(value);
  const resolvedHex = resolveColorHex(value);
  const [hexDraft, setHexDraft] = useState<string>(() => (choice === "custom" ? value : defaultCustomHex));

  useEffect(() => {
    if (choice === "custom") {
      setHexDraft(value);
    }
  }, [choice, value]);

  const invalidCustom = choice === "custom" && normalizeHexColor(hexDraft) === null;
  const pickerHex = normalizeHexColor(hexDraft) ?? resolvedHex ?? defaultCustomHex;

  function handleChoiceChange(next: ColorChoice) {
    if (next === "custom") {
      const targetHex = normalizeHexColor(hexDraft) ?? resolvedHex ?? defaultCustomHex;
      setHexDraft(targetHex);
      onChange(targetHex);
      return;
    }
    onChange(next);
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-end gap-2">
        <ChoiceSelect label={label} value={choice} onChange={handleChoiceChange} items={COLOR_CHOICES} testId={testId} />
        <span
          className="mb-1 inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-card px-2.5 font-mono text-xs text-muted-foreground"
          title={resolvedHex ?? "Default player colour"}
        >
          <span
            className="size-3.5 rounded-full border border-border"
            style={{ backgroundColor: resolvedHex ?? "transparent" }}
            aria-hidden
          />
          {resolvedHex ?? "none"}
        </span>
      </div>

      {choice === "custom" ? (
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="color"
            aria-label={`${label} picker`}
            value={pickerHex}
            onChange={(e) => {
              const normalized = normalizeHexColor(e.target.value);
              if (normalized) {
                setHexDraft(normalized);
                onChange(normalized);
              }
            }}
            className="h-9 w-11 cursor-pointer rounded-md border border-input bg-card p-0.5"
          />
          <Input
            id={hexInputId}
            value={hexDraft}
            placeholder="#ffd166"
            onChange={(e) => {
              const raw = e.target.value;
              setHexDraft(raw);
              const normalized = normalizeHexColor(raw);
              if (normalized) {
                onChange(normalized);
              }
            }}
            className="w-32 bg-card font-mono text-xs"
            data-testid={`${testId}-hex`}
          />
          {invalidCustom ? <span className="text-xs text-destructive">Enter #RGB or #RRGGBB</span> : null}
        </div>
      ) : null}
    </div>
  );
}
