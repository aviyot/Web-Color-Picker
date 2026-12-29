# Hue Lab 🎨

**Hue Lab** is an RGB color mixer and color name finder. Mix any color with sliders, see its closest named color, and copy its HEX, RGB, HSL and OKLCH codes in one click.

Built with [Next.js](https://nextjs.org) (App Router), React, TypeScript, [Tailwind CSS v4](https://tailwindcss.com), [shadcn/ui](https://ui.shadcn.com) (Base UI / `base-nova`), and [Lucide](https://lucide.dev).

## Features

- **Large live preview** – the color name and HEX code, with text that automatically switches to stay readable on any background.
- **RGB sliders** – each slider track shows how the whole color changes along that channel.
- **Channel lock** – switch off a channel to keep it fixed while using **− Darker**, **Random** and **+ Lighter**.
- **Step control** – choose how much −/+ changes each active channel. Values stop at 0 and 255, and each button is disabled when it cannot change any active channel.
- **Copy color codes** – HEX, RGB, HSL and modern [OKLCH](https://developer.mozilla.org/en-US/docs/Web/CSS/color_value/oklch), each with a copy button.
- **Direct color input** – paste a HEX (`#3A7BD5` / `#F0A`) or `rgb(r, g, b)` value, or use the built-in visual color picker.
- **WCAG contrast meter** – live contrast ratios and AAA / AA / AA Large / Fail grades against white and black text.
- **Closest named color** – the name, distance and a side-by-side comparison, plus a **Use it** button to jump to the exact named color.
- **Shareable URL, Undo & recent colors** – the active color syncs to `?color=RRGGBB`, discrete changes can be undone, and your recent colors are saved in `localStorage`.
- **Responsive layout** – side by side on desktop, stacked on mobile.

Color names come from [The Color API](https://www.thecolorapi.com). Requests are debounced, so dragging a slider doesn't flood the API.

## Getting started

Requirements: Node.js 20.9 or later.

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

> On Windows PowerShell, if script execution is blocked, use `npm.cmd` instead of `npm`.

### Scripts

| Command         | Description                      |
| --------------- | -------------------------------- |
| `npm run dev`   | Start the development server     |
| `npm run build`     | Create a production build        |
| `npm run start`     | Serve the production build       |
| `npm run typecheck` | Run TypeScript type checking     |
| `npm test`          | Run the color helper unit tests  |

### Environment variables

| Variable               | Description                                                                                   | Default                 |
| ---------------------- | --------------------------------------------------------------------------------------------- | ----------------------- |
| `NEXT_PUBLIC_SITE_URL` | Public site URL, used for canonical and Open Graph URLs. Set this when you deploy. | `http://localhost:3000` |

## Project structure

```text
app/
  layout.tsx            Root layout, Geist fonts, metadata and viewport
  page.tsx              Home page
  globals.css           Tailwind v4 theme tokens and custom slider/shell styles
  icon.svg              App icon / favicon
  manifest.ts           Web app manifest
  opengraph-image.tsx   Generated social sharing image
components/
  ColorPicker.tsx       Main app UI and state
  ChannelSlider.tsx     Single RGB channel: lock switch, number input and slider
  CopyField.tsx         Read-only value with a copy button
  ui/                   shadcn/ui Base UI components (base-nova)
lib/
  color.ts              Color helpers (HEX/HSL/OKLCH conversion, step logic, contrast)
  color.test.ts         Unit tests for color helpers
  site.ts               Site name, description and URL
  utils.ts              Shared className helper (`cn`)
components.json         shadcn/ui configuration (Base UI / base-nova / Lucide)
postcss.config.mjs      Tailwind CSS v4 PostCSS config
```

## License

This project doesn't include a license yet.
