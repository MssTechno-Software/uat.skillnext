// Generates src/accessibility/theme-coverage.generated.css.
//
// Why: the Contrast and Dark themes (src/accessibility/accessibility.css) work
// by remapping the exact Tailwind colour classes the pages use
// (html[data-a11y-contrast="dark"] body [class~="bg-[#F4F7F7]"] { ... }).
// Any colour class that is not listed there keeps its light-theme colour, so
// new pages and components showed dark text on dark surfaces, white cards in
// the Dark theme, and so on.
//
// This script scans src/ for hex colour classes (bg-[#..], text-[#..],
// border-[#..] ...), skips every class accessibility.css already maps
// globally, and writes a rule for each remaining class using the same
// conventions as accessibility.css:
//   Dark:     pale backgrounds → --a11y-surface / --a11y-surface-raised,
//             dark text → --a11y-text / --a11y-muted (coloured text keeps its hue,
//             lightened), light borders → --a11y-border.
//   Contrast: pale backgrounds → white / light grey, dark text → black (coloured
//             text keeps its hue, darkened), light borders → black.
// Colours that already work on the theme (brand teal and gold, white text)
// are left unchanged.
//
// The generated rules are not !important, so every hand-written rule in
// accessibility.css still wins; they only beat Tailwind's layered utilities.
// Classes written with "!" (Tailwind important) cannot be overridden from
// outside the utilities layer; they are listed at the end of the run.
//
// Run after adding new colour classes:  npm run theme:coverage

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const srcDir = path.join(root, "src");
const themeCss = fs.readFileSync(path.join(srcDir, "accessibility", "accessibility.css"), "utf8");
const outFile = path.join(srcDir, "accessibility", "theme-coverage.generated.css");

// --- Classes accessibility.css already maps globally ------------------------

const covered = { dark: new Set(), high: new Set() };
for (const rule of themeCss.split("}")) {
  const selectors = rule.split("{")[0];
  for (const theme of ["dark", "high"]) {
    if (!selectors.includes(`data-a11y-contrast="${theme}"`)) continue;
    for (const selector of selectors.split(",")) {
      if (/data-a11y-page=|data-a11y-region=/.test(selector)) continue; // page-scoped
      for (const match of selector.matchAll(/\[class~="([^"]+)"\]/g)) covered[theme].add(match[1]);
    }
  }
}

// --- Colour classes used in the source ---------------------------------------

const TOKEN =
  /(?<![\w-])((?:[a-z0-9-]+:)*)(!?)(bg|text|border(?:-[trblxy])?|ring|divide|from|via|to|fill|stroke|outline|decoration|caret|accent)-\[#([0-9A-Fa-f]{3,8})\](?:\/(\d{1,3}))?(?![\w-])/g;

const files = [];
(function walk(dir) {
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    if (fs.statSync(full).isDirectory()) walk(full);
    else if (/\.(jsx?|tsx?)$/.test(name)) files.push(full);
  }
})(srcDir);

const tokens = new Map();
for (const file of files) {
  const text = fs.readFileSync(file, "utf8");
  for (const match of text.matchAll(TOKEN)) {
    const [token, variantText, important, utility, hex, opacity] = match;
    tokens.set(token, { token, variants: variantText ? variantText.slice(0, -1).split(":") : [], important: Boolean(important), utility, hex, opacity });
  }
}

// --- Colour maths --------------------------------------------------------------

function rgb(hex) {
  let value = hex.length <= 4 ? [...hex].map((c) => c + c).join("") : hex;
  value = value.slice(0, 6);
  return [0, 2, 4].map((i) => parseInt(value.slice(i, i + 2), 16) / 255);
}
const linear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const luminance = ([r, g, b]) => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
function saturation([r, g, b]) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  return max === min ? 0 : (max - min) / (1 - Math.abs(2 * l - 1));
}

const KIND = {
  bg: "surface", from: "surface", via: "surface", to: "surface",
  text: "ink", fill: "ink", stroke: "ink", decoration: "ink", caret: "ink",
  border: "line", "border-t": "line", "border-r": "line", "border-b": "line", "border-l": "line",
  "border-x": "line", "border-y": "line", divide: "line", outline: "line", ring: "ring", accent: "ring",
};

/** The colour for a theme, or null when the original colour already works there. */
function mapColour(theme, kind, hex) {
  const colour = rgb(hex);
  const y = luminance(colour);
  const s = saturation(colour);
  const neutral = s < 0.25;
  const source = `#${hex.toUpperCase()}`;
  if (theme === "dark") {
    if (kind === "surface") return y >= 0.85 ? "var(--a11y-surface)" : y >= 0.55 ? "var(--a11y-surface-raised)" : null;
    if (kind === "ink") {
      if (y >= 0.5) return null;
      if (neutral) return y < 0.06 ? "var(--a11y-text)" : "var(--a11y-muted)";
      return `color-mix(in srgb, ${source} 38%, #F1F6F5)`;
    }
    if (kind === "line") {
      if (y >= 0.5) return "var(--a11y-border)";
      return neutral ? "var(--a11y-border)" : `color-mix(in srgb, ${source} 45%, #F1F6F5)`;
    }
    return null; // focus rings: brand gold / teal stay visible
  }
  // Contrast theme
  if (kind === "surface") return y >= 0.85 ? "#FFFFFF" : y >= 0.55 ? "#F0F0F0" : null;
  if (kind === "ink") {
    if (y >= 0.5) return null;
    return neutral ? "#000000" : `color-mix(in srgb, ${source} 62%, #000000)`;
  }
  if (kind === "line") return y >= 0.5 || neutral ? "#000000" : `color-mix(in srgb, ${source} 70%, #000000)`;
  return null;
}

const withOpacity = (colour, opacity) => (opacity ? `color-mix(in srgb, ${colour} ${Math.min(100, Number(opacity))}%, transparent)` : colour);

function declarations(utility, colour) {
  switch (utility) {
    case "bg": return `background-color: ${colour};`;
    case "text": return `color: ${colour};`;
    case "border": return `border-color: ${colour};`;
    case "border-t": return `border-top-color: ${colour};`;
    case "border-r": return `border-right-color: ${colour};`;
    case "border-b": return `border-bottom-color: ${colour};`;
    case "border-l": return `border-left-color: ${colour};`;
    case "border-x": return `border-left-color: ${colour}; border-right-color: ${colour};`;
    case "border-y": return `border-top-color: ${colour}; border-bottom-color: ${colour};`;
    case "divide": return `border-color: ${colour};`;
    case "ring": return `--tw-ring-color: ${colour};`;
    case "from": return `--tw-gradient-from: ${colour};`;
    case "via": return `--tw-gradient-via: ${colour};`;
    case "to": return `--tw-gradient-to: ${colour};`;
    case "fill": return `fill: ${colour};`;
    case "stroke": return `stroke: ${colour};`;
    case "outline": return `outline-color: ${colour};`;
    case "decoration": return `text-decoration-color: ${colour};`;
    case "caret": return `caret-color: ${colour};`;
    case "accent": return `accent-color: ${colour};`;
    default: return "";
  }
}

// --- Variants ------------------------------------------------------------------

const BREAKPOINTS = { sm: "40rem", md: "48rem", lg: "64rem", xl: "80rem", "2xl": "96rem" };
const PSEUDO = {
  hover: ":hover", focus: ":focus", "focus-visible": ":focus-visible", "focus-within": ":focus-within",
  active: ":active", disabled: ":disabled", first: ":first-child", last: ":last-child", odd: ":nth-child(odd)", even: ":nth-child(even)",
};

/** { prefix, suffix, media[] } for the variants, or null when a variant is not supported. */
function variantParts(variants) {
  let prefix = "";
  let suffix = "";
  const media = [];
  for (const variant of variants) {
    if (BREAKPOINTS[variant]) media.push(`(min-width: ${BREAKPOINTS[variant]})`);
    else if (PSEUDO[variant]) {
      suffix += PSEUDO[variant];
      if (variant === "hover") media.push("(hover: hover)");
    } else if (variant === "group-hover") {
      prefix += ".group:hover ";
      media.push("(hover: hover)");
    } else if (variant === "group-focus-within") prefix += ".group:focus-within ";
    else if (variant === "placeholder") suffix += "::placeholder";
    else return null;
  }
  return { prefix, suffix, media };
}

// --- Output ----------------------------------------------------------------------

const THEMES = ["dark", "high"];
const rules = { dark: [], high: [] };
const importantTokens = [];
const unsupported = [];

for (const item of [...tokens.values()].sort((a, b) => a.token.localeCompare(b.token))) {
  if (item.important) {
    importantTokens.push(item.token);
    continue;
  }
  const parts = variantParts(item.variants);
  if (!parts) {
    unsupported.push(item.token);
    continue;
  }
  for (const theme of THEMES) {
    if (covered[theme].has(item.token)) continue;
    let colour = mapColour(theme, KIND[item.utility], item.hex);
    // A state colour (hover etc.) that already works keeps its own colour, so a
    // remapped base colour on the same element does not hide the state change.
    if (!colour && item.variants.length) colour = `#${item.hex.toUpperCase()}`;
    if (!colour) continue;
    const selector = `html[data-a11y-contrast="${theme}"] body ${parts.prefix}[class~="${item.token}"]${parts.suffix}${item.utility === "divide" ? " > :not(:last-child)" : ""}`;
    const body = `${selector} { ${declarations(item.utility, withOpacity(colour, item.opacity))} }`;
    rules[theme].push(parts.media.length ? `@media ${parts.media.join(" and ")} { ${body} }` : body);
  }
}

const header = `/*
 * GENERATED by scripts/generate-theme-coverage.mjs — do not edit by hand.
 * Contrast and Dark theme colours for every hex colour class in src/ that
 * accessibility.css does not map globally. Rules are not !important, so the
 * hand-written rules in accessibility.css always take priority.
 * Regenerate with: npm run theme:coverage
 */
`;
const output = `${header}\n/* Dark theme */\n${rules.dark.join("\n")}\n\n/* Contrast theme */\n${rules.high.join("\n")}\n`;
fs.writeFileSync(outFile, output);

console.log(`theme-coverage.generated.css: ${rules.dark.length} dark rules, ${rules.high.length} contrast rules (${tokens.size} colour classes scanned).`);
if (importantTokens.length) console.log(`Not covered — "!" (important) colour classes, use the plain class instead where possible: ${importantTokens.join(" ")}`);
if (unsupported.length) console.log(`Not covered — unsupported variants: ${unsupported.join(" ")}`);
