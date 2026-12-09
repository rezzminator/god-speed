import type { ThemeKey } from 'claude-code';

// The band's colour while god speed is on: a theme colour name, which follows the user's theme, or a hex colour; and
// the ink, the text colour drawn on that fill.

/** The theme colours the band accepts, as `color` names them. */
export const THEME_COLORS = ['suggestion', 'remember', 'success', 'error', 'warning', 'merged', 'claude', 'permission', 'planMode', 'autoAccept', 'promptBorder', 'bashBorder', 'ide'] as const satisfies readonly ThemeKey[];
export const DEFAULT_COLOR = 'warning';

export const COLOR_HINT = `use a theme colour name (${THEME_COLORS.join(', ')}) or a hex colour such as #ffb000`;

/** The normalised fill for `raw`, or undefined when it is neither a theme colour name nor `#rgb` / `#rrggbb`. */
export function colorParse(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const text = raw.trim();
  if ((THEME_COLORS as readonly string[]).includes(text)) return text;
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(text);
  if (hex === null) return undefined;
  const digits = hex[1]!.toLowerCase();
  return '#' + (digits.length === 3 ? Array.from(digits).map((d) => d + d).join('') : digits);
}

function luminance(hex: string): number {
  const channel = (at: number): number => {
    const v = parseInt(hex.slice(at, at + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

/** The text colour on `fill`: `inverseText` on a theme colour, else black or white, whichever contrasts more (black on a tie). */
export function inkOn(fill: string): string {
  if (!fill.startsWith('#')) return 'inverseText';
  const l = luminance(fill);
  return (l + 0.05) / 0.05 >= 1.05 / (l + 0.05) ? '#000000' : '#ffffff';
}
