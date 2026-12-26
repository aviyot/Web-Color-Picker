import { strict as assert } from "node:assert";
import { test } from "node:test";
import {
  BLACK_RGB,
  WHITE_RGB,
  canAdjustChannels,
  channelGradient,
  clamp,
  contrastRatio,
  decValue,
  hexToRgb,
  incValue,
  isLight,
  parseColorInput,
  randomValue,
  relativeLuminance,
  rgbEquals,
  stepValues,
  toHex,
  toHslString,
  toOklchString,
  toRgbString,
  wcagGrade,
  type RGB,
} from "./color";

const allActive = { red: true, green: true, blue: true };
const noneActive = { red: false, green: false, blue: false };

test("adjustment availability follows the lower and upper limits", () => {
  assert.equal(canAdjustChannels(BLACK_RGB, allActive, 16, decValue), false);
  assert.equal(canAdjustChannels(BLACK_RGB, allActive, 16, incValue), true);
  assert.equal(canAdjustChannels(WHITE_RGB, allActive, 16, decValue), true);
  assert.equal(canAdjustChannels(WHITE_RGB, allActive, 16, incValue), false);
});

test("only active channels determine whether an adjustment is available", () => {
  const rgb: RGB = { red: 0, green: 255, blue: 128 };
  const redOnly = { red: true, green: false, blue: false };
  const greenOnly = { red: false, green: true, blue: false };

  assert.equal(canAdjustChannels(rgb, redOnly, 16, decValue), false);
  assert.equal(canAdjustChannels(rgb, redOnly, 16, incValue), true);
  assert.equal(canAdjustChannels(rgb, greenOnly, 16, decValue), true);
  assert.equal(canAdjustChannels(rgb, greenOnly, 16, incValue), false);
  assert.equal(canAdjustChannels(rgb, allActive, 16, decValue), true);
  assert.equal(canAdjustChannels(rgb, allActive, 16, incValue), true);
  assert.equal(canAdjustChannels(rgb, noneActive, 16, decValue), false);
  assert.equal(canAdjustChannels(rgb, noneActive, 16, incValue), false);
});

test("increasing reaches 255 when the next step would exceed it", () => {
  assert.equal(incValue(0, 16), 15);
  assert.equal(incValue(250, 16), 255);
  assert.equal(incValue(255, 16), 255);
});

test("a step of one can increase from zero", () => {
  assert.equal(incValue(0, 1), 1);
  assert.equal(canAdjustChannels(BLACK_RGB, allActive, 1, incValue), true);
});

test("clamp enforces bounds and handles non-finite numbers", () => {
  assert.equal(clamp(-10), 0);
  assert.equal(clamp(300), 255);
  assert.equal(clamp(128), 128);
  assert.equal(clamp(Number.NaN), 0);
  assert.equal(clamp(Number.POSITIVE_INFINITY), 0);
  assert.equal(clamp(Number.NEGATIVE_INFINITY, 1, 10), 1);
  assert.equal(clamp(50, 1, 10), 10);
});

test("toHex formats clamped rounded RGB values", () => {
  assert.equal(toHex(BLACK_RGB), "#000000");
  assert.equal(toHex(WHITE_RGB), "#FFFFFF");
  assert.equal(toHex({ red: 255, green: 0, blue: 128 }), "#FF0080");
  assert.equal(toHex({ red: -5, green: 127.6, blue: 300 }), "#0080FF");
});

test("hexToRgb parses valid 3- and 6-digit hex codes and rejects invalid inputs", () => {
  assert.deepEqual(hexToRgb("#3a7bd5"), { red: 58, green: 123, blue: 213 });
  assert.deepEqual(hexToRgb("  #FF0080  "), { red: 255, green: 0, blue: 128 });
  assert.deepEqual(hexToRgb("00cc88"), { red: 0, green: 204, blue: 136 });
  assert.deepEqual(hexToRgb("#f0a"), { red: 255, green: 0, blue: 170 });
  assert.deepEqual(hexToRgb("FFF"), WHITE_RGB);
  assert.equal(hexToRgb(""), null);
  assert.equal(hexToRgb("#12"), null);
  assert.equal(hexToRgb("#12345"), null);
  assert.equal(hexToRgb("#1234567"), null);
  assert.equal(hexToRgb("invalid"), null);
  assert.equal(hexToRgb("#GGGGGG"), null);
});

test("parseColorInput accepts HEX and RGB syntax and rejects invalid values", () => {
  assert.deepEqual(parseColorInput("#0F0"), { red: 0, green: 255, blue: 0 });
  assert.deepEqual(parseColorInput("3a7bd5"), { red: 58, green: 123, blue: 213 });
  assert.deepEqual(parseColorInput("rgb(255, 128, 0)"), { red: 255, green: 128, blue: 0 });
  assert.deepEqual(parseColorInput("  RGB( 12 34 56 ) "), { red: 12, green: 34, blue: 56 });
  assert.equal(parseColorInput("rgb(256, 0, 0)"), null);
  assert.equal(parseColorInput("rgb(-1, 0, 0)"), null);
  assert.equal(parseColorInput("hsl(0, 100%, 50%)"), null);
  assert.equal(parseColorInput("not-a-color"), null);
});

test("string converters format RGB, HSL, and OKLCH accurately", () => {
  assert.equal(toRgbString({ red: 10, green: 20, blue: 30 }), "rgb(10, 20, 30)");
  assert.equal(toHslString(BLACK_RGB), "hsl(0, 0%, 0%)");
  assert.equal(toHslString(WHITE_RGB), "hsl(0, 0%, 100%)");
  assert.equal(toHslString({ red: 128, green: 128, blue: 128 }), "hsl(0, 0%, 50%)");
  assert.equal(toHslString({ red: 255, green: 0, blue: 0 }), "hsl(0, 100%, 50%)");
  assert.equal(toHslString({ red: 0, green: 255, blue: 0 }), "hsl(120, 100%, 50%)");
  assert.equal(toHslString({ red: 0, green: 0, blue: 255 }), "hsl(240, 100%, 50%)");
  assert.equal(toHslString({ red: 255, green: 255, blue: 0 }), "hsl(60, 100%, 50%)");

  assert.equal(toOklchString(BLACK_RGB), "oklch(0% 0 none)");
  assert.equal(toOklchString(WHITE_RGB), "oklch(100% 0 none)");
  assert.equal(toOklchString({ red: 128, green: 128, blue: 128 }), "oklch(60% 0 none)");
  assert.equal(toOklchString({ red: 255, green: 0, blue: 0 }), "oklch(62.8% 0.258 29.2)");
  assert.equal(toOklchString({ red: 0, green: 255, blue: 0 }), "oklch(86.6% 0.295 142.5)");
  assert.equal(toOklchString({ red: 0, green: 0, blue: 255 }), "oklch(45.2% 0.313 264.1)");
  assert.equal(toOklchString({ red: 255, green: 255, blue: 0 }), "oklch(96.8% 0.211 109.8)");
});

test("WCAG luminance, contrast ratio, grade, and isLight behave accurately", () => {
  assert.equal(relativeLuminance(BLACK_RGB), 0);
  assert.equal(relativeLuminance(WHITE_RGB), 1);
  assert.equal(contrastRatio(BLACK_RGB, WHITE_RGB), 21);
  assert.equal(contrastRatio(WHITE_RGB, BLACK_RGB), 21);

  assert.equal(wcagGrade(7), "AAA");
  assert.equal(wcagGrade(4.5), "AA");
  assert.equal(wcagGrade(3), "AA Large");
  assert.equal(wcagGrade(2.99), "Fail");

  assert.equal(isLight({ red: 0, green: 255, blue: 0 }), true);
  assert.equal(isLight({ red: 0, green: 204, blue: 136 }), true);
  assert.equal(isLight(BLACK_RGB), false);
  assert.equal(isLight(WHITE_RGB), true);
  assert.equal(isLight({ red: 0, green: 0, blue: 255 }), false);
});

test("decValue clamps cleanly at zero", () => {
  assert.equal(decValue(32, 16), 16);
  assert.equal(decValue(16, 16), 0);
  assert.equal(decValue(10, 16), 0);
  assert.equal(decValue(0, 16), 0);
});

test("stepValues and randomValue produce an unbiased lattice across edge steps", () => {
  const step1 = stepValues(1);
  assert.equal(step1.length, 256);
  assert.equal(step1[0], 0);
  assert.equal(step1[255], 255);
  assert.equal(new Set(step1).size, 256);

  const step16 = stepValues(16);
  assert.equal(step16.length, 17);
  assert.equal(step16[0], 0);
  assert.equal(step16[1], 15);
  assert.equal(step16[16], 255);

  assert.deepEqual(stepValues(255), [0, 254, 255]);
  assert.equal(stepValues(0).length, 256);

  assert.equal(randomValue(16, () => 0), 0);
  assert.equal(randomValue(16, () => 0.999999), 255);
  assert.equal(randomValue(255, () => 0), 0);
  assert.equal(randomValue(255, () => 0.5), 254);
  assert.equal(randomValue(255, () => 0.999999), 255);
});

test("rgbEquals and channelGradient work as expected", () => {
  assert.equal(rgbEquals(BLACK_RGB, { red: 0, green: 0, blue: 0 }), true);
  assert.equal(rgbEquals(BLACK_RGB, { red: 1, green: 0, blue: 0 }), false);
  assert.equal(
    channelGradient({ red: 10, green: 20, blue: 30 }, "green"),
    "linear-gradient(to right, rgb(10, 0, 30), rgb(10, 255, 30))"
  );
});
