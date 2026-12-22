// Every surface in the room, by the name it has in Blender (work/lib.py there).
// `size` is how many metres one copy of the picture covers; [0,0] means the picture fits once.
export type Surface = { c?: string; r?: number; m?: number; map?: string; size?: [number, number]; n?: string; nsize?: [number, number]; ns?: number; alpha?: number; gloss?: number; glow?: 'screen' | 'laptop' | 'led' | 'bulb'; double?: boolean };
const weave = (c: string, r = 0.9, extra: Surface = {}): Surface => ({ c, r, map: 'weave', size: [0.27, 0.27], ...extra });
export const SURFACES: Record<string, Surface> = {
  wall: { c: '#c8c6bc', r: 0.62, n: 'paint-n', nsize: [1, 1], ns: 0.7 },
  ceiling: { c: '#d3d1c9', r: 0.95 },
  trim: { c: '#e4e2da', r: 0.34 }, doorwhite: { c: '#e0ded5', r: 0.4 }, gloss: { c: '#e8e7e2', r: 0.16 }, bedwhite: { c: '#e2e0d8', r: 0.32 },
  carpet: { c: '#c6baa8', r: 1, map: 'carpet', size: [0.9, 0.9], n: 'carpet-n', nsize: [0.9, 0.9], ns: 0.9 },
  acacia: { r: 0.36, map: 'acacia', size: [2.111, 0.512] }, espresso: { c: '#54423a', r: 0.42, map: 'espresso', size: [1.2, 1.2] }, shelfwood: { c: '#c78a62', r: 0.48, map: 'shelfwood', size: [1.6, 1.6] },
  sheet: weave('#c4ab91', 0.88, { n: 'sheet-n', nsize: [2.24, 2.32], ns: 1 }), duvet: weave('#7d7770', 0.92), plum: weave('#3b2d35'), navy: weave('#232a42'), quilt: weave('#dcd9d2', 0.85), curtain: weave('#938b88', 0.62, { double: true }), sheer: weave('#e2ddd2', 0.9, { double: true }), chairgrey: weave('#7e7b7a', 0.92), shade: weave('#7a5a38', 0.9, { double: true }), purifier: weave('#7b7c7e', 0.85, { size: [0.14, 0.14] }),
  chairpad: { c: '#2b292a', r: 0.4, map: 'leather', size: [0.4, 0.4] },
  blackmetal: { c: '#1b1b1c', r: 0.38 }, plastic_black: { c: '#1c1c1e', r: 0.42 }, plastic_white: { c: '#e3e1da', r: 0.36 }, mirrorframe: { c: '#171516', r: 0.3 }, cone: { c: '#242426', r: 0.6 }, shadetrim: { c: '#2b1a12', r: 0.8 },
  steel: { c: '#bcb9b5', r: 0.3, m: 1 }, chrome: { c: '#eeeeee', r: 0.08, m: 1 },
  painting: { r: 0.55, map: 'painting', size: [0, 0] }, poster: { r: 0.3, map: 'poster', size: [0, 0] }, catmat: { r: 0.55, map: 'catmat', size: [0, 0] }, prints: { r: 0.32, map: 'prints', size: [0, 0] }, keys: { r: 0.55, map: 'keys', size: [0, 0] },
  p_matte: { r: 0.78 }, p_satin: { r: 0.36 }, p_gloss: { r: 0.12 }, p_cloth: { r: 0.92, map: 'weave', size: [0.2, 0.2] },
  model: { r: 0.42, map: 'models' },
  // lit by themselves or see-through: no light map
  crystal: { c: '#ffffff', r: 0.03, alpha: 0.34 }, clear: { c: '#dfe6ea', r: 0.1, alpha: 0.13, double: true }, water: { c: '#dfe9ec', r: 0.03, alpha: 0.1 }, night: { c: '#06080d', r: 0.05 }, mirror: { c: '#eeeeee', r: 0, m: 1 },
  screen: { c: '#050507', r: 0.22, gloss: 0.3, glow: 'screen' }, laptopscreen: { c: '#050507', r: 0.2, gloss: 0.4, glow: 'laptop' }, led: { c: '#111111', r: 0.5, glow: 'led' }, bulb: { c: '#ddd6cc', r: 0.5, glow: 'bulb' }
};

// Each baked light and the mood it belongs to. Colours are light, not paint: they can go past 1.
export const LIGHTS = ['lamp0', 'lamp1', 'desk', 'screen', 'led', 'moon', 'main', 'closet', 'hall'] as const;
export type Light = (typeof LIGHTS)[number];
export const FULL: Record<Light, [number, number, number]> = {
  lamp0: [10.5, 7.7, 5.2], lamp1: [10.5, 7.7, 5.2], desk: [2.7, 0.68, 0.84], screen: [0.35, 0.55, 1.05], led: [0.5, 0.47, 0.21], moon: [0.14, 0.21, 0.4], main: [5.2, 3.9, 2.7], closet: [5, 3.6, 2.2], hall: [3.4, 2.5, 1.6]
};
export type Mood = { on: Partial<Record<Light, number>>; exposure: number };
