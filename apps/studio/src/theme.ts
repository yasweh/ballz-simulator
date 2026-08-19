/** Republic Rumble broadcast palette, mirrored from the renderer so preview and export agree. */
export const THEME = {
  ink: 0x080e1a,
  studio: 0x0d1728,
  panel: 0x12203a,
  arena: 0x0b1524,
  line: 0x22344f,
  cream: 0xf3ead9,
  muted: 0x93a6c2,
  red: 0xd1333f,
  gold: 0xe3b55c,
} as const;

export const BRAND = {
  name: "REPUBLIC RUMBLE",
  handle: "@REPUBLICRUMBLE",
  studioLabel: "SIMULATION STUDIO",
  disclosure: "FIKSI PARODI · TIDAK RESMI",
} as const;

export const hexOf = (color: string, fallback = 0xe3b55c): number => {
  const parsed = Number.parseInt(color.replace("#", ""), 16);
  return Number.isFinite(parsed) ? parsed : fallback;
};
