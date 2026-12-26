"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Alert,
  Badge,
  Button,
  ButtonGroup,
  Card,
  Col,
  Container,
  Form,
  InputGroup,
  Navbar,
  Placeholder,
  Row,
  Stack,
} from "react-bootstrap";
import ChannelSlider from "@/components/ChannelSlider";
import CopyField from "@/components/CopyField";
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

interface ColorName {
  value: string;
  closest_named_hex: string;
  exact_match_name: boolean;
  distance: number;
}

const DEFAULT_STEP = 16;
const INITIAL_RGB: RGB = { red: 42, green: 157, blue: 143 };
const ALL_CHECKED: Record<ColorKey, boolean> = { red: true, green: true, blue: true };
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

function contrastBadgeVariant(grade: WcagGrade) {
  if (grade === "AAA" || grade === "AA") return { bg: "success" as const, text: undefined };
  if (grade === "AA Large") return { bg: "warning" as const, text: "dark" as const };
  return { bg: "danger" as const, text: undefined };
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
        const next = [rgb, ...prev.filter((item) => toHex(item) !== currentHex)].slice(
          0,
          MAX_RECENT_COLORS
        );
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
    { label: "White text", textHex: "#ffffff", ratio: whiteContrast, grade: wcagGrade(whiteContrast) },
    { label: "Black text", textHex: "#000000", ratio: blackContrast, grade: wcagGrade(blackContrast) },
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
  const previewTitle = error ? "Name unavailable" : colorName ? colorName.value : "…";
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
    <div className="app-shell" style={{ "--current": rgbString } as React.CSSProperties}>
      <Navbar bg="dark" data-bs-theme="dark" className="shadow-sm">
        <Container>
          <Navbar.Brand className="d-flex align-items-center gap-2">
            <span className="brand-dot" style={{ background: rgbString }} aria-hidden="true" />
            <h1 className="h5 mb-0 fw-semibold">{SITE_NAME}</h1>
          </Navbar.Brand>
          <Navbar.Text className="d-none d-md-block small">
            Mix a color, find its name and copy its code
          </Navbar.Text>
        </Container>
      </Navbar>

      <div className="visually-hidden" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>

      {/* Mobile-only preview that stays visible while scrolling through the controls. */}
      <div
        className="mobile-preview sticky-top d-lg-none shadow"
        style={{ background: rgbString, color: textColor }}
      >
        <Container className="d-flex align-items-center justify-content-between gap-3 py-3">
          <div className="min-w-0">
            <div className="small fw-semibold text-uppercase opacity-75">{nameLabel}</div>
            <div className={`fw-bold fs-5 text-truncate ${loading ? "opacity-50" : ""}`}>
              {namePrefix}
              {previewTitle}
              {loading && (
                <span className="spinner-grow spinner-grow-sm ms-2 align-middle" aria-hidden="true" />
              )}
            </div>
            <div className="small opacity-75 font-monospace">{rgbString}</div>
          </div>
          <div className="font-monospace fs-5 fw-semibold">{hex}</div>
        </Container>
      </div>

      <Container as="main" className="py-4">
        <Row className="g-4">
          <Col lg={7} className="order-2 order-lg-1">
            <Card className="shadow-sm border-0 overflow-hidden h-100">
              <div
                className="preview d-none d-lg-flex flex-column justify-content-end p-4"
                style={{ background: rgbString, color: textColor }}
              >
                <div className="text-uppercase small opacity-75 fw-semibold">
                  {nameLabel}
                  {colorName && !colorName.exact_match_name && !loading && !error && (
                    <span className="ms-1">
                      · closest named color is {closestHex}
                    </span>
                  )}
                </div>
                <div className={`display-5 fw-bold mb-1 text-break ${loading ? "opacity-50" : ""}`}>
                  {namePrefix}
                  {previewTitle}
                  {loading && (
                    <span
                      className="spinner-grow spinner-grow-sm ms-3 align-middle"
                      aria-hidden="true"
                    />
                  )}
                </div>
                <div className="font-monospace fs-4">{hex}</div>
              </div>

              <Card.Body className="p-4">
                <h2 className="h6 text-uppercase text-body-secondary fw-semibold mb-3">
                  Color codes
                </h2>
                <Stack gap={2}>
                  <CopyField label="HEX" value={hex} />
                  <CopyField label="RGB" value={rgbString} />
                  <CopyField label="HSL" value={toHslString(rgb)} />
                  <CopyField label="OKLCH" value={toOklchString(rgb)} />
                </Stack>

                <h2 className="h6 text-uppercase text-body-secondary fw-semibold mt-4 mb-3">
                  Closest named color
                </h2>
                {error ? (
                  <Alert
                    variant="warning"
                    className="mb-0 py-2 d-flex flex-wrap align-items-center justify-content-between gap-2"
                  >
                    <span>Couldn&apos;t load the color name. Check your connection and try again.</span>
                    <Button
                      size="sm"
                      variant="outline-dark"
                      onClick={() => setRetryCount((c) => c + 1)}
                    >
                      Retry
                    </Button>
                  </Alert>
                ) : colorName && closestHex && closestRgb ? (
                  <div className="d-flex flex-wrap align-items-center gap-3">
                    <div className="compare-swatch d-flex rounded-3 overflow-hidden shadow-sm">
                      <div style={{ background: rgbString }} title="Your color" />
                      <div style={{ background: closestHex }} title={colorName.value} />
                    </div>
                    <div className="flex-grow-1 min-w-0">
                      <div className="fw-semibold">
                        {colorName.value}{" "}
                        {colorName.exact_match_name ? (
                          <Badge bg="success">Exact match</Badge>
                        ) : (
                          <Badge bg="secondary" title="Lower is closer">
                            Distance {colorName.distance}
                          </Badge>
                        )}
                      </div>
                      <div className="small text-body-secondary font-monospace">
                        {closestHex} · {toRgbString(closestRgb)}
                      </div>
                    </div>
                    {!colorName.exact_match_name && (
                      <Button
                        size="sm"
                        variant="outline-primary"
                        className="text-nowrap"
                        onClick={() => applyDiscreteColor(closestRgb)}
                      >
                        Use it
                      </Button>
                    )}
                  </div>
                ) : (
                  <Placeholder animation="glow">
                    <Placeholder xs={6} /> <Placeholder xs={4} />
                  </Placeholder>
                )}

                <h2 className="h6 text-uppercase text-body-secondary fw-semibold mt-4 mb-3">
                  Contrast (WCAG)
                </h2>
                <Row className="g-2">
                  {contrastSamples.map((sample) => {
                    const badgeStyle = contrastBadgeVariant(sample.grade);
                    return (
                      <Col sm={6} key={sample.label}>
                        <div className="contrast-tile d-flex align-items-center gap-3 p-2 rounded-3">
                          <div
                            className="contrast-chip d-flex align-items-center justify-content-center rounded-2 fw-bold"
                            style={{ background: rgbString, color: sample.textHex }}
                            aria-hidden="true"
                          >
                            Aa
                          </div>
                          <div className="flex-grow-1 min-w-0">
                            <div className="small fw-semibold">{sample.label}</div>
                            <div className="small font-monospace text-body-secondary">
                              {sample.ratio.toFixed(2)}:1
                            </div>
                          </div>
                          <Badge bg={badgeStyle.bg} text={badgeStyle.text}>
                            {sample.grade}
                          </Badge>
                        </div>
                      </Col>
                    );
                  })}
                </Row>
              </Card.Body>
            </Card>
          </Col>

          <Col lg={5} className="order-1 order-lg-2">
            <Card className="shadow-sm border-0 h-100">
              <Card.Body className="p-4">
                <h2 className="h5 fw-semibold mb-1">Mix your color</h2>
                <p className="small text-body-secondary mb-3">
                  Drag the sliders, or switch off a channel to lock it while using −, Random
                  and +.
                </p>

                <Form.Group className="mb-3" controlId="color-input">
                  <InputGroup size="sm" hasValidation>
                    <Form.Control
                      type="color"
                      value={hex}
                      onChange={(e) => {
                        const parsed = hexToRgb(e.target.value);
                        if (parsed) applyDiscreteColor(parsed);
                      }}
                      className="color-well"
                      title="Pick a color visually"
                      aria-label="Visual color picker"
                    />
                    <Form.Control
                      type="text"
                      className="font-monospace"
                      placeholder="#RRGGBB or rgb(r, g, b)"
                      aria-label="Enter HEX or RGB color"
                      isInvalid={colorInputInvalid}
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
                    <Form.Control.Feedback type="invalid">
                      Enter a valid HEX (e.g. #3A7BD5) or rgb(r, g, b) value.
                    </Form.Control.Feedback>
                  </InputGroup>
                </Form.Group>

                {COLORS.map((color) => (
                  <ChannelSlider
                    key={color}
                    color={color}
                    rgb={rgb}
                    checked={checkStatus[color]}
                    onCheckedChange={(checked) =>
                      setCheckStatus((prev) => ({ ...prev, [color]: checked }))
                    }
                    onValueChange={(value) =>
                      setRgbIfChanged((prev) => ({ ...prev, [color]: value }))
                    }
                  />
                ))}

                <hr className="my-4" />

                <Form.Group className="mb-3" controlId="step">
                  <InputGroup>
                    <InputGroup.Text>Step</InputGroup.Text>
                    <Form.Control
                      type="number"
                      min={1}
                      max={255}
                      aria-label="Step"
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
                  <Form.Text>How much −/+ change each active channel.</Form.Text>
                </Form.Group>

                <ButtonGroup className="w-100 mb-2" aria-label="Adjust color">
                  <Button
                    variant="primary"
                    disabled={!canDecrease}
                    onClick={() => updateChecked((v) => decValue(v, step))}
                    title="Decrease active channels"
                  >
                    − Darker
                  </Button>
                  <Button
                    variant="dark"
                    disabled={noneActive}
                    onClick={generateRandomColor}
                  >
                    Random
                  </Button>
                  <Button
                    variant="primary"
                    disabled={!canIncrease}
                    onClick={() => updateChecked((v) => incValue(v, step))}
                    title="Increase active channels"
                  >
                    + Lighter
                  </Button>
                </ButtonGroup>
                <div className="d-flex gap-2">
                  <Button
                    variant="outline-secondary"
                    className="flex-fill"
                    disabled={history.length === 0}
                    onClick={undo}
                  >
                    Undo
                  </Button>
                  <Button
                    variant="outline-secondary"
                    className="flex-fill"
                    onClick={reset}
                  >
                    Reset
                  </Button>
                </div>

                {recentColors.length > 0 && (
                  <div className="mt-4">
                    <div className="small text-uppercase text-body-secondary fw-semibold mb-2">
                      Recent colors
                    </div>
                    <div className="d-flex flex-wrap gap-2">
                      {recentColors.map((color) => {
                        const swatchHex = toHex(color);
                        const isActive = swatchHex === hex;
                        return (
                          <button
                            key={swatchHex}
                            type="button"
                            className={`recent-swatch ${isActive ? "recent-swatch-active" : ""}`}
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
              </Card.Body>
            </Card>
          </Col>
        </Row>

        <footer className="text-center small text-body-secondary mt-4 mb-0">
          Color names by{" "}
          <a href="https://www.thecolorapi.com" target="_blank" rel="noreferrer">
            The Color API
          </a>
        </footer>
      </Container>
    </div>
  );
}
