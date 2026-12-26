export type ColorKey = "red" | "green" | "blue";
export type RGB = Record<ColorKey, number>;

export const COLORS: ColorKey[] = ["red", "green", "blue"];

export const BLACK_RGB: RGB = { red: 0, green: 0, blue: 0 };
export const WHITE_RGB: RGB = { red: 255, green: 255, blue: 255 };
const DARK_TEXT_RGB: RGB = { red: 33, green: 37, blue: 41 };

export const rgbEquals = (a: RGB, b: RGB) =>
  a.red === b.red && a.green === b.green && a.blue === b.blue;

export const clamp = (value: number, min = 0, max = 255) =>
  Math.min(max, Math.max(min, Number.isFinite(value) ? value : min));

export const toRgbString = ({ red, green, blue }: RGB) =>
  `rgb(${red}, ${green}, ${blue})`;

export const toHex = ({ red, green, blue }: RGB) =>
  "#" +
  [red, green, blue]
    .map((v) => clamp(Math.round(v)).toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();

export const hexToRgb = (hex: string): RGB | null => {
  const cleaned = hex.trim().replace(/^#/, "");
  let fullHex: string;
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    fullHex = cleaned
      .split("")
      .map((ch) => ch + ch)
      .join("");
  } else if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    fullHex = cleaned;
  } else {
    return null;
  }
  const n = parseInt(fullHex, 16);
  return { red: (n >> 16) & 255, green: (n >> 8) & 255, blue: n & 255 };
};

export const parseColorInput = (input: string): RGB | null => {
  const hexMatch = hexToRgb(input);
  if (hexMatch) return hexMatch;

  const trimmed = input.trim();
  const rgbMatch = trimmed.match(
    /^rgb\(\s*(\d{1,3})\s*(?:,\s*|\s+)(\d{1,3})\s*(?:,\s*|\s+)(\d{1,3})\s*\)$/i
  );
  if (!rgbMatch) return null;

  const red = Number(rgbMatch[1]);
  const green = Number(rgbMatch[2]);
  const blue = Number(rgbMatch[3]);
  if (red > 255 || green > 255 || blue > 255) return null;
  return { red, green, blue };
};

export const toHslString = ({ red, green, blue }: RGB) => {
  const r = red / 255;
  const g = green / 255;
  const b = blue / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  let h = 0;
  let s = 0;
  if (d !== 0) {
    s = d / (1 - Math.abs(2 * l - 1));
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h = Math.round(h * 60);
    if (h < 0) h += 360;
  }
  return `hsl(${h}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`;
};

const srgbToLinear = (v: number) => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

/** Converts sRGB to OKLCH (Björn Ottosson's OKLab matrices). */
export const toOklch = ({ red, green, blue }: RGB) => {
  const r = srgbToLinear(red);
  const g = srgbToLinear(green);
  const b = srgbToLinear(blue);

  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);

  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;

  const C = Math.hypot(A, B);
  const H = (Math.atan2(B, A) * 180) / Math.PI;
  return { l: L, c: C, h: H < 0 ? H + 360 : H };
};

export const toOklchString = (rgb: RGB) => {
  const { l, c, h } = toOklch(rgb);
  // Grays have no meaningful hue; CSS uses `none` for that.
  const hue = c < 0.0005 ? "none" : +h.toFixed(1);
  return `oklch(${+(l * 100).toFixed(1)}% ${+c.toFixed(3)} ${hue})`;
};

/** WCAG 2.1 relative luminance for an sRGB color (0 = black, 1 = white). */
export const relativeLuminance = ({ red, green, blue }: RGB) =>
  0.2126 * srgbToLinear(red) +
  0.7152 * srgbToLinear(green) +
  0.0722 * srgbToLinear(blue);

/** WCAG 2.1 contrast ratio between two sRGB colors (1 to 21). */
export const contrastRatio = (a: RGB, b: RGB) => {
  const l1 = relativeLuminance(a);
  const l2 = relativeLuminance(b);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
};

export type WcagGrade = "AAA" | "AA" | "AA Large" | "Fail";

export const wcagGrade = (ratio: number): WcagGrade => {
  if (ratio >= 7) return "AAA";
  if (ratio >= 4.5) return "AA";
  if (ratio >= 3) return "AA Large";
  return "Fail";
};

export const isLight = (rgb: RGB) =>
  contrastRatio(rgb, DARK_TEXT_RGB) > contrastRatio(rgb, WHITE_RGB);

export const incValue = (value: number, step: number) => {
  if (value === 0 && step > 1) return step - 1;
  return Math.min(value + step, 255);
};

export const decValue = (value: number, step: number) =>
  value < step ? 0 : value - step;

export const canAdjustChannels = (
  rgb: RGB,
  active: Record<ColorKey, boolean>,
  step: number,
  adjust: (value: number, step: number) => number
) => COLORS.some((color) => active[color] && adjust(rgb[color], step) !== rgb[color]);

/** Returns all unique channel values reachable from 0 by repeated `incValue` steps. */
export const stepValues = (step: number): number[] => {
  const safeStep = clamp(Math.round(step), 1, 255);
  const values: number[] = [0];
  let current = 0;
  while (current < 255) {
    current = incValue(current, safeStep);
    values.push(current);
  }
  return values;
};

export const randomValue = (step: number, rng: () => number = Math.random) => {
  const values = stepValues(step);
  const idx = Math.min(values.length - 1, Math.max(0, Math.floor(rng() * values.length)));
  return values[idx];
};

/** Gradient showing how the color changes as one channel goes 0 → 255. */
export const channelGradient = (rgb: RGB, color: ColorKey) =>
  `linear-gradient(to right, ${toRgbString({ ...rgb, [color]: 0 })}, ${toRgbString({
    ...rgb,
    [color]: 255,
  })})`;
