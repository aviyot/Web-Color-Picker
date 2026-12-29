"use client";

import { useState } from "react";
import { Lock } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { channelGradient, clamp, type ColorKey, type RGB } from "@/lib/color";
import { cn } from "@/lib/utils";

const LABELS: Record<ColorKey, string> = {
  red: "Red",
  green: "Green",
  blue: "Blue",
};

const LABEL_COLORS: Record<ColorKey, string> = {
  red: "text-red-600",
  green: "text-emerald-700",
  blue: "text-blue-600",
};

interface Props {
  color: ColorKey;
  rgb: RGB;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  onValueChange: (value: number) => void;
}

export default function ChannelSlider({
  color,
  rgb,
  checked,
  onCheckedChange,
  onValueChange,
}: Props) {
  const id = `channel-${color}`;
  const [draft, setDraft] = useState(String(rgb[color]));
  const [focused, setFocused] = useState(false);

  const commitDraft = (raw: string) => {
    if (raw.trim() === "") return;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return;
    const next = clamp(Math.round(parsed));
    if (next !== rgb[color]) onValueChange(next);
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <Switch
            id={`${id}-active`}
            checked={checked}
            onCheckedChange={(nextChecked) => onCheckedChange(nextChecked)}
            title={checked ? "Channel is active" : "Channel is locked"}
            aria-label={`Include ${LABELS[color]} in -, random and +`}
          />
          <Label
            id={`${id}-label`}
            htmlFor={`${id}-number`}
            className={cn("font-semibold", LABEL_COLORS[color])}
          >
            {LABELS[color]}
          </Label>
          {!checked && (
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              <Lock className="size-3" aria-hidden="true" />
              locked
            </span>
          )}
        </div>
        <Input
          id={`${id}-number`}
          type="number"
          min={0}
          max={255}
          value={focused ? draft : String(rgb[color])}
          onFocus={() => {
            setDraft(String(rgb[color]));
            setFocused(true);
          }}
          onChange={(e) => {
            const raw = e.target.value;
            setDraft(raw);
            commitDraft(raw);
          }}
          onBlur={() => {
            commitDraft(draft);
            setFocused(false);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.currentTarget.blur();
            }
          }}
          className="h-7 w-[4.5rem] text-right font-mono text-xs tabular-nums sm:text-sm"
          aria-label={`${LABELS[color]} value`}
        />
      </div>
      <div
        className={cn(
          "channel-slider py-1 transition-opacity",
          !checked && "opacity-50"
        )}
        style={{ "--track": channelGradient(rgb, color) } as React.CSSProperties}
      >
        <Slider
          id={id}
          min={0}
          max={255}
          value={[rgb[color]]}
          onValueChange={(val) => {
            const next = Array.isArray(val) ? val[0] : val;
            if (typeof next === "number" && Number.isFinite(next)) {
              onValueChange(next);
            }
          }}
          aria-labelledby={`${id}-label`}
        />
      </div>
    </div>
  );
}
