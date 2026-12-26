export const SITE_NAME = "Hue Lab";
export const SITE_TITLE = "Hue Lab — RGB Color Mixer & Color Name Finder";
export const SITE_DESCRIPTION =
  "Mix any RGB color with sliders, discover its closest color name and copy its HEX, RGB, HSL and OKLCH codes in one click.";
const rawSiteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
export const SITE_URL =
  rawSiteUrl && /^https?:\/\//i.test(rawSiteUrl)
    ? rawSiteUrl
    : "http://localhost:3000";
