"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Loader2,
  Minus,
  Pipette,
  Plus,
  RefreshCw,
  RotateCcw,
  Shuffle,
  Undo2,
} from "lucide-react";
import ChannelSlider from "@/components/ChannelSlider";
import CopyField from "@/components/CopyField";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ButtonGroup } from "@/components/ui/button-group";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@/components/ui/input-group";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import {
  BLACK_RGB,
  COLORS,
  WHITE_RGB,
  canAdjustChannels,
  clamp,
  contrastRatio,
  decValue,
  hexToRgb,
  incValue,
  isLight,
  parseColorInput,
  randomValue,
  rgbEquals,
  toHex,
  toHslString,
  toOklchString,
  toRgbString,
  wcagGrade,
  type ColorKey,
  type RGB,
  type WcagGrade,
} from "@/lib/color";
import { SITE_NAME } from "@/lib/site";
import { cn } from "@/lib/utils";

interface ColorName {
  value: string;
  closest_named_hex: string;
  exact_match_name: boolean;
  distance: number;
}

const DEFAULT_STEP = 16;
const INITIAL_RGB: RGB = { red: 42, green: 157, blue: 143 };
const ALL_CHECKED: Record<ColorKey, boolean> = {
  red: true,
  green: true,
  blue: true,
};
const MAX_CACHE_SIZE = 500;
const MAX_HISTORY_SIZE = 20;
const MAX_RECENT_COLORS = 8;
const RECENT_STORAGE_KEY = "hue-lab-recent-colors";
const FETCH_DEBOUNCE_MS = 250;
const FETCH_TIMEOUT_MS = 8000;
const URL_SYNC_DEBOUNCE_MS = 300;
const RECENT_DEBOUNCE_MS = 600;

const COLOR_NAME_CACHE = new Map<string, ColorName>();

function cacheColorName(key: string, value: ColorName) {
  if (COLOR_NAME_CACHE.size >= MAX_CACHE_SIZE) {
    const oldestKey = COLOR_NAME_CACHE.keys().next().value;
    if (oldestKey !== undefined) COLOR_NAME_CACHE.delete(oldestKey);
  }
  COLOR_NAME_CACHE.set(key, value);
}

function isValidColorName(name: unknown): name is ColorName {
  if (!name || typeof name !== "object") return false;
  const candidate = name as Record<string, unknown>;
  return (
    typeof candidate.value === "string" &&
    candidate.value.trim().length > 0 &&
    typeof candidate.closest_named_hex === "string" &&
    hexToRgb(candidate.closest_named_hex) !== null &&
    typeof candidate.exact_match_name === "boolean" &&
    typeof candidate.distance === "number" &&
    Number.isFinite(candidate.distance)
  );
}

function contrastBadgeProps(grade: WcagGrade): {
  variant: "default" | "secondary" | "destructive";
  className?: string;
} {
  if (grade === "AAA" || grade === "AA") {
    return {
      variant: "default",
      className: "bg-emerald-600 text-white",
    };
  }
  if (grade === "AA Large") {
    return {
      variant: "secondary",
      className: "bg-amber-400/90 text-amber-950",
    };
  }
  return { variant: "destructive" };
}

export default function ColorPicker() {
  const [rgb, setRgb] = useState<RGB>(INITIAL_RGB);
  const [ready, setReady] = useState(false);
  const [history, setHistory] = useState<RGB[]>([]);
  const [recentColors, setRecentColors] = useState<RGB[]>([]);
  const [step, setStep] = useState(DEFAULT_STEP);
  const [stepDraft, setStepDraft] = useState(String(DEFAULT_STEP));
  const [stepFocused, setStepFocused] = useState(false);
  const [colorInputDraft, setColorInputDraft] = useState("");
  const [colorInputFocused, setColorInputFocused] = useState(false);
  const [colorInputInvalid, setColorInputInvalid] = useState(false);
  const [checkStatus, setCheckStatus] = useState(ALL_CHECKED);
  const [colorName, setColorName] = useState<ColorName | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retryCount, setRetryCount] = useState(0);

  const setRgbIfChanged = useCallback((updater: RGB | ((prev: RGB) => RGB)) => {
    setRgb((prev) => {
      const next = typeof updater === "function" ? updater(prev) : updater;
      return rgbEquals(prev, next) ? prev : next;
    });
  }, []);

  const applyDiscreteColor = useCallback(
    (updater: RGB | ((prev: RGB) => RGB)) => {
      const next = typeof updater === "function" ? updater(rgb) : updater;
      if (rgbEquals(rgb, next)) return;
      const previous = rgb;
      setRgb(next);
      setHistory((prevHistory) => [
        ...prevHistory.slice(-(MAX_HISTORY_SIZE - 1)),
        previous,
      ]);
    },
    [rgb]
  );

  const undo = () => {
    if (history.length === 0) return;
    const previous = history[history.length - 1];
    setHistory((prevHistory) => prevHistory.slice(0, -1));
    setRgb(previous);
  };

  useEffect(() => {
    setColorInputInvalid(false);
  }, [rgb.red, rgb.green, rgb.blue]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const urlColorParam = params.get("color");
    const hashColorParam = window.location.hash.replace(/^#/, "");
    const fromUrl =
      (urlColorParam ? hexToRgb(urlColorParam) : null) ??
      (hashColorParam ? hexToRgb(hashColorParam) : null);

    setRgb(
      fromUrl ?? {
        red: randomValue(DEFAULT_STEP),
        green: randomValue(DEFAULT_STEP),
        blue: randomValue(DEFAULT_STEP),
      }
    );

    try {
      const raw = window.localStorage.getItem(RECENT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const valid: RGB[] = [];
          const seen = new Set<string>();
          for (const item of parsed) {
            if (typeof item !== "string") continue;
            const color = hexToRgb(item);
            if (!color) continue;
            const key = toHex(color);
            if (seen.has(key)) continue;
            seen.add(key);
            valid.push(color);
            if (valid.length >= MAX_RECENT_COLORS) break;
          }
          setRecentColors(valid);
        }
      }
    } catch {
      // Ignore storage read/parse errors (e.g. privacy mode).
    }

    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;

    const key = `${rgb.red},${rgb.green},${rgb.blue}`;
    const cached = COLOR_NAME_CACHE.get(key);
    if (cached) {
      setColorName(cached);
      setError(false);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    let timedOut = false;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    setLoading(true);
    setError(false);

    // Debounce so dragging a slider doesn't flood the API.
    const debounceId = setTimeout(() => {
      timeoutId = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, FETCH_TIMEOUT_MS);

      fetch(`https://www.thecolorapi.com/id?rgb=${key}`, {
        signal: controller.signal,
      })
        .then((res) => {
          if (!res.ok) throw new Error(res.statusText);
          return res.json();
        })
        .then((data: { name?: unknown }) => {
          if (!isValidColorName(data?.name)) {
            throw new Error("Invalid color API response");
          }
          cacheColorName(key, data.name);
          setColorName(data.name);
          setError(false);
          setLoading(false);
        })
        .catch((err) => {
          if (err?.name === "AbortError" && !timedOut) return;
          setError(true);
          setLoading(false);
        })
        .finally(() => {
          if (timeoutId !== null) clearTimeout(timeoutId);
        });
    }, FETCH_DEBOUNCE_MS);

    return () => {
      clearTimeout(debounceId);
      if (timeoutId !== null) clearTimeout(timeoutId);
      controller.abort();
    };
  }, [ready, rgb.red, rgb.green, rgb.blue, retryCount]);

  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => {
      try {
        const url = new URL(window.location.href);
        url.searchParams.set("color", toHex(rgb).slice(1));
        url.hash = "";
        window.history.replaceState(null, "", url.toString());
      } catch {
        // Ignore history restrictions.
      }
    }, URL_SYNC_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [ready, rgb]);

  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => {
      setRecentColors((prev) => {
        const currentHex = toHex(rgb);
        if (prev.length > 0 && toHex(prev[0]) === currentHex) return prev;
        const next = [
          rgb,
          ...prev.filter((item) => toHex(item) !== currentHex),
        ].slice(0, MAX_RECENT_COLORS);
        try {
          window.localStorage.setItem(
            RECENT_STORAGE_KEY,
            JSON.stringify(next.map((item) => toHex(item)))
          );
        } catch {
          // Ignore storage write errors.
        }
        return next;
      });
    }, RECENT_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [ready, rgb]);

  const updateChecked = (fn: (value: number) => number) =>
    applyDiscreteColor((prev) => {
      const next = { ...prev };
      for (const color of COLORS) {
        if (checkStatus[color]) next[color] = fn(prev[color]);
      }
      return next;
    });

  const generateRandomColor = useCallback(() => {
    applyDiscreteColor((prev) => {
      const next = { ...prev };
      for (const color of COLORS) {
        if (checkStatus[color]) next[color] = randomValue(step);
      }
      return next;
    });
  }, [checkStatus, step, applyDiscreteColor]);

  const commitStepDraft = (raw: string) => {
    if (raw.trim() === "") return;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return;
    setStep(clamp(Math.round(parsed), 1, 255));
  };

  const reset = () => {
    applyDiscreteColor(BLACK_RGB);
    setStep(DEFAULT_STEP);
    setStepDraft(String(DEFAULT_STEP));
    setCheckStatus(ALL_CHECKED);
  };

  const hex = toHex(rgb);
  const rgbString = toRgbString(rgb);
  const textColor = isLight(rgb) ? "#212529" : "#ffffff";
  const whiteContrast = contrastRatio(rgb, WHITE_RGB);
  const blackContrast = contrastRatio(rgb, BLACK_RGB);
  const contrastSamples = [
    {
      label: "White text",
      textHex: "#ffffff",
      ratio: whiteContrast,
      grade: wcagGrade(whiteContrast),
    },
    {
      label: "Black text",
      textHex: "#000000",
      ratio: blackContrast,
      grade: wcagGrade(blackContrast),
    },
  ];
  const closestHex = colorName?.closest_named_hex.toUpperCase();
  const closestRgb = closestHex ? hexToRgb(closestHex) : null;
  const noneActive = COLORS.every((c) => !checkStatus[c]);
  const canDecrease = canAdjustChannels(rgb, checkStatus, step, decValue);
  const canIncrease = canAdjustChannels(rgb, checkStatus, step, incValue);

  const nameLabel = loading
    ? "Finding name…"
    : error
      ? "Name unavailable"
      : !colorName
        ? "Finding name…"
        : colorName.exact_match_name
          ? "✓ Exact color name"
          : "≈ Approximate name";
  const namePrefix =
    !loading && !error && colorName && !colorName.exact_match_name ? "≈ " : "";
  const previewTitle = error
    ? "Name unavailable"
    : colorName
      ? colorName.value
      : "…";
  const liveAnnouncement = `${hex}, ${
    error
      ? "color name unavailable"
      : loading
        ? "finding color name"
        : colorName
          ? colorName.value
          : ""
  }`;

  return (
    <div
      className="app-shell"
      style={{ "--current": rgbString } as React.CSSProperties}
    >
      <header className="border-b border-zinc-800/80 bg-zinc-950 text-zinc-50 shadow-xs">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span
              className="size-5 rounded-full border-2 border-white/70 transition-colors duration-200"
              style={{ background: rgbString }}
              aria-hidden="true"
            />
            <h1 className="text-base font-semibold tracking-tight">
              {SITE_NAME}
            </h1>
          </div>
          <p className="hidden text-xs text-zinc-400 md:block">
            Mix a color, find its name and copy its code
          </p>
        </div>
      </header>

      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>

      {/* Mobile-only preview that stays visible while scrolling through the controls. */}
      <div
        className="sticky top-0 z-20 min-h-20 shadow-md transition-colors duration-200 lg:hidden"
        style={{ background: rgbString, color: textColor }}
      >
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="min-w-0">
            <div className="text-[11px] font-semibold uppercase tracking-wide opacity-75">
              {nameLabel}
            </div>
            <div
              className={cn(
                "truncate text-lg font-bold",
                loading && "opacity-60"
              )}
            >
              {namePrefix}
              {previewTitle}
              {loading && (
                <Loader2
                  className="ml-2 inline size-4 animate-spin align-middle"
                  aria-hidden="true"
                />
              )}
            </div>
            <div className="font-mono text-xs opacity-75 tabular-nums">
              {rgbString}
            </div>
          </div>
          <div className="shrink-0 font-mono text-lg font-semibold tabular-nums">
            {hex}
          </div>
        </div>
      </div>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
          <div className="order-2 lg:order-1 lg:col-span-7">
            <Card className="h-full gap-0 pt-0 shadow-sm [--card-spacing:--spacing(6)]">
              <div
                className="hidden min-h-[260px] flex-col justify-end p-6 transition-colors duration-200 lg:flex"
                style={{ background: rgbString, color: textColor }}
              >
                <div className="text-xs font-semibold uppercase tracking-wider opacity-75">
                  {nameLabel}
                  {colorName &&
                    !colorName.exact_match_name &&
                    !loading &&
                    !error && (
                      <span className="ml-1.5">
                        · closest named color is {closestHex}
                      </span>
                    )}
                </div>
                <div
                  className={cn(
                    "mt-1 mb-1 break-words text-4xl font-bold tracking-tight xl:text-5xl",
                    loading && "opacity-60"
                  )}
                >
                  {namePrefix}
                  {previewTitle}
                  {loading && (
                    <Loader2
                      className="ml-3 inline size-6 animate-spin align-middle"
                      aria-hidden="true"
                    />
                  )}
                </div>
                <div className="font-mono text-2xl font-semibold tabular-nums">
                  {hex}
                </div>
              </div>

              <CardContent className="space-y-6 py-6">
                <section>
                  <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Color codes
                  </h2>
                  <div className="space-y-2">
                    <CopyField label="HEX" value={hex} />
                    <CopyField label="RGB" value={rgbString} />
                    <CopyField label="HSL" value={toHslString(rgb)} />
                    <CopyField label="OKLCH" value={toOklchString(rgb)} />
                  </div>
                </section>

                <section>
                  <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Closest named color
                  </h2>
                  {error ? (
                    <Alert className="border-amber-300 bg-amber-50 text-amber-950">
                      <AlertTriangle className="text-amber-600" />
                      <AlertDescription className="flex flex-wrap items-center justify-between gap-2 text-amber-900">
                        <span>
                          Couldn&apos;t load the color name. Check your
                          connection and try again.
                        </span>
                        <Button
                          size="sm"
                          variant="outline"
                          className="border-amber-400 bg-white text-amber-950 hover:bg-amber-100"
                          onClick={() => setRetryCount((c) => c + 1)}
                        >
                          <RefreshCw className="size-3.5" />
                          Retry
                        </Button>
                      </AlertDescription>
                    </Alert>
                  ) : colorName && closestHex && closestRgb ? (
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="flex h-12 w-16 shrink-0 overflow-hidden rounded-lg shadow-xs ring-1 ring-black/10 sm:w-24">
                        <div
                          className="flex-1"
                          style={{ background: rgbString }}
                          title="Your color"
                        />
                        <div
                          className="flex-1"
                          style={{ background: closestHex }}
                          title={colorName.value}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 font-semibold">
                          <span>{colorName.value}</span>
                          {colorName.exact_match_name ? (
                            <Badge className="bg-emerald-600 text-white">
                              Exact match
                            </Badge>
                          ) : (
                            <Badge
                              variant="secondary"
                              title="Lower is closer"
                            >
                              Distance {colorName.distance}
                            </Badge>
                          )}
                        </div>
                        <div className="font-mono text-xs text-muted-foreground tabular-nums">
                          {closestHex} · {toRgbString(closestRgb)}
                        </div>
                      </div>
                      {!colorName.exact_match_name && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="shrink-0"
                          onClick={() => applyDiscreteColor(closestRgb)}
                        >
                          <Pipette className="size-3.5" />
                          Use it
                        </Button>
                      )}
                    </div>
                  ) : (
                    <div className="flex items-center gap-3">
                      <Skeleton className="h-12 w-16 shrink-0 rounded-lg sm:w-24" />
                      <div className="flex-1 space-y-2">
                        <Skeleton className="h-4 w-40" />
                        <Skeleton className="h-3 w-32" />
                      </div>
                    </div>
                  )}
                </section>

                <section>
                  <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Contrast (WCAG)
                  </h2>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {contrastSamples.map((sample) => {
                      const badge = contrastBadgeProps(sample.grade);
                      return (
                        <div
                          key={sample.label}
                          className="flex items-center gap-3 rounded-lg border border-border/70 bg-muted/50 p-2.5"
                        >
                          <div
                            className="flex size-10 shrink-0 items-center justify-center rounded-md text-sm font-bold ring-1 ring-inset ring-black/10"
                            style={{
                              background: rgbString,
                              color: sample.textHex,
                            }}
                            aria-hidden="true"
                          >
                            Aa
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-semibold">
                              {sample.label}
                            </div>
                            <div className="font-mono text-xs text-muted-foreground tabular-nums">
                              {sample.ratio.toFixed(2)}:1
                            </div>
                          </div>
                          <Badge
                            variant={badge.variant}
                            className={badge.className}
                          >
                            {sample.grade}
                          </Badge>
                        </div>
                      );
                    })}
                  </div>
                </section>
              </CardContent>
            </Card>
          </div>

          <div className="order-1 lg:order-2 lg:col-span-5">
            <Card className="h-full shadow-sm [--card-spacing:--spacing(6)]">
              <CardHeader>
                <CardTitle className="text-lg font-semibold">
                  Mix your color
                </CardTitle>
                <CardDescription>
                  Drag the sliders, or switch off a channel to lock it while
                  using −, Random and +.
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-4">
                <div>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={hex}
                      onChange={(e) => {
                        const parsed = hexToRgb(e.target.value);
                        if (parsed) applyDiscreteColor(parsed);
                      }}
                      className="color-well rounded-lg border border-input focus-visible:border-ring focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                      title="Pick a color visually"
                      aria-label="Visual color picker"
                    />
                    <Input
                      id="color-input"
                      type="text"
                      className="font-mono text-xs sm:text-sm"
                      placeholder="#RRGGBB or rgb(r, g, b)"
                      aria-label="Enter HEX or RGB color"
                      aria-invalid={colorInputInvalid}
                      value={colorInputFocused ? colorInputDraft : hex}
                      onFocus={() => {
                        setColorInputDraft(hex);
                        setColorInputFocused(true);
                      }}
                      onChange={(e) => {
                        const raw = e.target.value;
                        setColorInputDraft(raw);
                        const parsed = parseColorInput(raw);
                        if (parsed) {
                          setColorInputInvalid(false);
                          applyDiscreteColor(parsed);
                        } else if (raw.trim() === "") {
                          setColorInputInvalid(false);
                        }
                      }}
                      onBlur={() => {
                        const trimmed = colorInputDraft.trim();
                        if (trimmed !== "") {
                          const parsed = parseColorInput(trimmed);
                          if (parsed) {
                            setColorInputInvalid(false);
                            applyDiscreteColor(parsed);
                          } else {
                            setColorInputInvalid(true);
                          }
                        } else {
                          setColorInputInvalid(false);
                        }
                        setColorInputFocused(false);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          const trimmed = colorInputDraft.trim();
                          const parsed = parseColorInput(trimmed);
                          if (parsed) {
                            setColorInputInvalid(false);
                            applyDiscreteColor(parsed);
                            e.currentTarget.blur();
                          } else if (trimmed !== "") {
                            setColorInputInvalid(true);
                          }
                        }
                      }}
                    />
                  </div>
                  {colorInputInvalid && (
                    <p className="mt-1.5 text-xs text-destructive">
                      Enter a valid HEX (e.g. #3A7BD5) or rgb(r, g, b) value.
                    </p>
                  )}
                </div>

                <div className="space-y-4">
                  {COLORS.map((color) => (
                    <ChannelSlider
                      key={color}
                      color={color}
                      rgb={rgb}
                      checked={checkStatus[color]}
                      onCheckedChange={(checked) =>
                        setCheckStatus((prev) => ({
                          ...prev,
                          [color]: checked,
                        }))
                      }
                      onValueChange={(value) =>
                        setRgbIfChanged((prev) => ({
                          ...prev,
                          [color]: value,
                        }))
                      }
                    />
                  ))}
                </div>

                <Separator className="my-4" />

                <div className="space-y-1.5">
                  <InputGroup className="h-9 bg-background">
                    <InputGroupAddon
                      align="inline-start"
                      className="h-full border-r border-input bg-muted/60 px-3"
                    >
                      <InputGroupText className="text-xs font-medium text-foreground/80">
                        Step
                      </InputGroupText>
                    </InputGroupAddon>
                    <InputGroupInput
                      id="step"
                      type="number"
                      min={1}
                      max={255}
                      aria-label="Step"
                      className="font-mono tabular-nums"
                      value={stepFocused ? stepDraft : String(step)}
                      onFocus={() => {
                        setStepDraft(String(step));
                        setStepFocused(true);
                      }}
                      onChange={(e) => {
                        const raw = e.target.value;
                        setStepDraft(raw);
                        commitStepDraft(raw);
                      }}
                      onBlur={() => {
                        commitStepDraft(stepDraft);
                        setStepFocused(false);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.currentTarget.blur();
                        }
                      }}
                    />
                  </InputGroup>
                  <p className="text-xs text-muted-foreground">
                    How much −/+ change each active channel.
                  </p>
                </div>

                <div className="space-y-2">
                  <ButtonGroup className="w-full" aria-label="Adjust color">
                    <Button
                      className="flex-1"
                      disabled={!canDecrease}
                      onClick={() => updateChecked((v) => decValue(v, step))}
                      title="Decrease active channels"
                    >
                      <Minus className="size-4" />
                      Darker
                    </Button>
                    <Button
                      variant="secondary"
                      className="flex-1 border-y border-input"
                      disabled={noneActive}
                      onClick={generateRandomColor}
                    >
                      <Shuffle className="size-4" />
                      Random
                    </Button>
                    <Button
                      className="flex-1"
                      disabled={!canIncrease}
                      onClick={() => updateChecked((v) => incValue(v, step))}
                      title="Increase active channels"
                    >
                      <Plus className="size-4" />
                      Lighter
                    </Button>
                  </ButtonGroup>

                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      variant="outline"
                      disabled={history.length === 0}
                      onClick={undo}
                    >
                      <Undo2 className="size-4" />
                      Undo
                    </Button>
                    <Button variant="outline" onClick={reset}>
                      <RotateCcw className="size-4" />
                      Reset
                    </Button>
                  </div>
                </div>

                {recentColors.length > 0 && (
                  <div className="pt-2">
                    <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Recent colors
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {recentColors.map((color) => {
                        const swatchHex = toHex(color);
                        const isActive = swatchHex === hex;
                        return (
                          <button
                            key={swatchHex}
                            type="button"
                            className={cn(
                              "size-8 cursor-pointer rounded-md ring-1 ring-inset ring-black/15 transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                              isActive &&
                                "ring-2 ring-foreground ring-offset-2 ring-offset-background"
                            )}
                            style={{ background: swatchHex }}
                            title={swatchHex}
                            aria-label={`Select recent color ${swatchHex}`}
                            aria-pressed={isActive}
                            onClick={() => applyDiscreteColor(color)}
                          />
                        );
                      })}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>

        <footer className="mt-6 text-center text-xs text-muted-foreground">
          Color names by{" "}
          <a
            href="https://www.thecolorapi.com"
            target="_blank"
            rel="noreferrer"
            className="font-medium text-foreground underline underline-offset-4 hover:text-primary"
          >
            The Color API
          </a>
        </footer>
      </main>
    </div>
  );
}
