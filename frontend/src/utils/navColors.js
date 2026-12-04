// Sidebar icon colours: bright, saturated versions of each item's colour so
// every icon reads clearly on the dark navy sidebar (no background chip).

const hexToHsl = (hex) => {
  const n = parseInt(String(hex).replace("#", ""), 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
};

/** The bright, colourful version of a colour: high saturation, ~66% lightness. */
export function vividColor(hex) {
  if (!/^#?[0-9a-f]{6}$/i.test(String(hex || ""))) return "#fbbf72";
  const [h, s] = hexToHsl(hex);
  if (s < 0.08) return "hsl(215, 30%, 88%)"; // greys stay a light neutral
  return `hsl(${Math.round(h)}, ${Math.round(Math.max(s, 0.85) * 100)}%, 66%)`;
}

/** For sidebars whose items have no colour of their own: one per position. */
export const NAV_PALETTE = ["#f7931e", "#3b82f6", "#10b981", "#ec4899", "#8b5cf6", "#06b6d4", "#eab308", "#ef4444", "#22c55e", "#a855f7"];
export const paletteColor = (index) => vividColor(NAV_PALETTE[index % NAV_PALETTE.length]);
