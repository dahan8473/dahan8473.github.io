// Every surface in the room, by the name it has in Blender (15-remodel.py there).
// `size` is how many metres one copy of the picture covers; [0,0] means the picture fits once.
// `d` is the close-up detail from a scan: [name, metres per copy, bump, light and dark].
// `x` is a model that brings its own pictures: colour, and bump with roughness.
export type Detail = [string, number, number, number];
export type Surface = { c?: string; r?: number; m?: number; map?: string; size?: [number, number]; n?: string; nsize?: [number, number]; ns?: number; d?: Detail; x?: string; fuzz?: number; coat?: number; alpha?: number; gloss?: number; glow?: 'screen' | 'laptop' | 'led' | 'bulb' | 'shade'; double?: boolean; gain?: [number, number, number] };
const lacquer = (c: string, r: number): Surface => ({ c, r, d: ['lacquer', 0.5, 0.1, 0.12] });
const own = (x: string, r: number, extra: Surface = {}): Surface => ({ x, r, ns: 1, ...extra });
export const SURFACES: Record<string, Surface> = {
  wall: { c: '#cbc9c1', r: 0.7, d: ['plastic', 0.42, 0.1, 0.06] }, ceiling: { c: '#d6d4cd', r: 0.95, d: ['plastic', 0.6, 0.1, 0.06] },
  trim: lacquer('#e4e2da', 0.34), doorwhite: lacquer('#e0ded5', 0.42), gloss: lacquer('#e8e7e2', 0.2), bedwhite: lacquer('#e2e0d8', 0.34), mirrorframe: { c: '#171516', r: 0.3, d: ['lacquer', 0.4, 0.25, 0] },
  carpet: { c: '#dcdcd8', r: 1, map: 'carpet', size: [0.9, 0.9], n: 'carpet-n', nsize: [0.9, 0.9], ns: 1.1, d: ['nap', 2.3, 0, 0.55], fuzz: 0.35 },
  acacia: { r: 0.4, map: 'acacia', size: [2.111, 0.512], coat: 1, gain: [1.25, 1.62, 1.95] }, espresso: { c: '#7d675c', r: 0.46, map: 'espresso', size: [1.2, 1.2] }, shelfwood: { c: '#ab8a72', r: 0.5, map: 'shelfwood', size: [1.6, 1.6] },
  spruce: { r: 0.2, map: 'spruce', size: [0, 0], coat: 1 }, rosewood: { r: 0.18, map: 'rosewood', size: [0, 0], coat: 1 }, ebony: { r: 0.44, map: 'ebony', size: [0, 0] }, cedar: { c: '#7a4427', r: 0.26, d: ['brushed', 0.2, 0.05, 0.5] },
  sheet: { c: '#c6baa8', r: 0.92, double: true, n: 'sheet-n', nsize: [2.24, 2.32], ns: 1, d: ['linen', 0.13, 0.22, 0.35], fuzz: 0.25 }, curtain: { c: '#a19d9e', r: 0.86, d: ['linen', 0.2, 0.5, 0.8], double: true, fuzz: 0.2 }, sheer: { c: '#e8e4db', r: 0.92, d: ['linen', 0.2, 0.5, 0.7], double: true }, purifier: { c: '#7b7c7e', r: 0.85, d: ['knit', 0.1, 0.5, 0.7] },
  shade: { c: '#bcac88', r: 0.95, d: ['cord', 0.11, 0.55, 0.9], glow: 'shade', double: true }, chairpad: { c: '#2b292a', r: 0.42, d: ['grain', 0.12, 0.6, 0.5] },
  blackmetal: { c: '#1b1b1c', r: 0.4, d: ['plastic', 0.05, 0.3, 0.2] }, plastic_black: { c: '#1c1c1e', r: 0.44, d: ['plastic', 0.06, 0.4, 0.2] }, plastic_white: { c: '#e3e1da', r: 0.38, d: ['plastic', 0.07, 0.25, 0.12] }, cone: { c: '#242426', r: 0.6 }, shadetrim: { c: '#2b1a12', r: 0.8 },
  steel: { c: '#bcb9b5', r: 0.26, m: 1, d: ['brushed', 0.1, 0.12, 0.5] }, chrome: { c: '#eeeeee', r: 0.08, m: 1 },
  painting: { r: 0.6, map: 'painting', size: [0, 0], d: ['hessian', 0.05, 0.3, 0.3] }, poster: { r: 0.3, map: 'poster', size: [0, 0] }, catmat: { r: 0.55, map: 'catmat', size: [0, 0], d: ['plastic', 0.05, 0.3, 0.1] }, prints: { r: 0.3, map: 'prints', size: [0, 0] }, keys: { r: 0.55, map: 'keys', size: [0, 0] }, spines: { r: 0.55, map: 'spines', size: [0, 0], d: ['kraft', 0.2, 0.2, 0.3] }, list: { r: 0.85 },
  p_matte: { r: 0.72 }, p_satin: { r: 0.36 }, p_gloss: { r: 0.12 }, p_cloth: { r: 0.95, d: ['fleece', 0.05, 0.7, 0.8], fuzz: 0.5 },
  f_plastic: { r: 0.46, d: ['plastic', 0.06, 0.35, 0.18] }, f_kraft: { r: 0.85, d: ['kraft', 0.25, 0.4, 0.45] }, f_poplin: { r: 0.72, d: ['hessian', 0.05, 0.45, 0.5] }, f_hessian: { r: 0.9, d: ['hessian', 0.12, 0.7, 0.9] }, f_terry: { r: 1, d: ['terry', 0.3, 1, 0.8], fuzz: 0.6 },
  x_duvet: own('duvet', 0.8, { fuzz: 0.35, gain: [1.75, 1.62, 1.44] }), x_pillow: own('pillow', 0.75, { d: ['hessian', 0.07, 0.3, 0.4], fuzz: 0.2 }), x_hoodie: own('hoodie', 0.75, { fuzz: 0.6 }), x_puffer: own('puffer', 0.12, { gain: [2.4, 2.4, 2.5] }), x_duffel: own('duffel', 0.4), x_bag: own('bag', 0.5), x_chair: own('chair', 0.35), x_headphones: own('headphones', 0.08), x_cap: own('cap', 0.7), x_slipper: own('slipper', 0.8, { fuzz: 0.4 }), x_laundry: own('laundry', 0.7), x_knit: own('knit', 0.8, { fuzz: 0.4 }), x_shirt: own('shirt', 0.7), x_coat: own('coat', 0.8, { fuzz: 0.4 }),
  model: { r: 0.42, map: 'models' },
  // lit by themselves or see-through: no light map
  crystal: { c: '#ffffff', r: 0.03, alpha: 0.34 }, clear: { c: '#dfe6ea', r: 0.08, alpha: 0.1, double: true }, water: { c: '#dfe9ec', r: 0.03, alpha: 0.1 }, amber: { c: '#8a4b14', r: 0.05, alpha: 0.6 }, night: { c: '#06080d', r: 0.05 }, mirror: { c: '#eeeeee', r: 0, m: 1 },
  screen: { c: '#050507', r: 0.22, gloss: 0.3, glow: 'screen' }, laptopscreen: { c: '#050507', r: 0.2, gloss: 0.4, glow: 'laptop' }, led: { c: '#111111', r: 0.5, glow: 'led' }, bulb: { c: '#ddd6cc', r: 0.5, glow: 'bulb' }
};

// Each baked light and the mood it belongs to. Colours are light, not paint: they can go past 1.
export const LIGHTS = ['lamp0', 'lamp1', 'desk', 'screen', 'led', 'moon', 'main', 'closet', 'hall'] as const;
export type Light = (typeof LIGHTS)[number];
export const FULL: Record<Light, [number, number, number]> = {
  lamp0: [9.2, 7.95, 6.5], lamp1: [9.2, 7.95, 6.5], desk: [2.7, 0.84, 0.94], screen: [0.35, 0.55, 1.05], led: [0.74, 0.64, 0.33], moon: [0.14, 0.19, 0.31], main: [4.8, 4.2, 3.5], closet: [4.6, 3.8, 2.8], hall: [3.4, 2.7, 1.9]
};
export type Mood = { on: Partial<Record<Light, number>>; exposure: number };
