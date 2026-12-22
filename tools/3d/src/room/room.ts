import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { FULL, LIGHTS, SURFACES, type Light, type Surface } from './surfaces';

export type Sheet = 'shell' | 'furn' | 'props' | 'models';
type Scales = Record<Sheet, Record<'A' | 'B' | 'C', [number, number, number]>>;

// Blender's x,y,z in metres to three's x,y,z.
export const at = (x: number, y: number, z: number) => new THREE.Vector3(x, z, -y);

// where each lamp hangs, for the bumps: lamp0 lamp1 desk screen moon main closet hall
const LAMPS = [[3.27, 1.565, 1.035], [3.27, 4.08, 1.035], [0.3, 3.9, 1.28], [0.149, 3.116, 1.08], [1.785, 4.395, 1.42], [2.29, 0.743, 2.313], [2.25, -0.26, 1.98], [0.424, -1.24, 1.05]].map((p) => at(p[0], p[1], p[2]));
const LIGHT_PARS = /* glsl */ `
#ifdef USE_LIGHTMAP
uniform sampler2D roomB; uniform sampler2D roomC; uniform mat3 mixA; uniform mat3 mixB; uniform mat3 mixC;
// stored as log2( 1 + 400 x ): 8 bits hold a lamp and a dark corner. Reading half a pixel to the side, at random, turns the last steps into grain.
float roomHash( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }
vec3 roomTexel( sampler2D t ) { vec2 j = ( vec2( roomHash( gl_FragCoord.xy ), roomHash( gl_FragCoord.yx + 47.0 ) ) - 0.5 ) * 1.1 / vec2( textureSize( t, 0 ) ); return ( exp2( texture2D( t, vLightMapUv + j ).rgb * 8.647458 ) - 1.0 ) * 0.0025; }
vec3 roomLight() { return mixA * roomTexel( lightMap ) + mixB * roomTexel( roomB ) + mixC * roomTexel( roomC ); }
#endif`;
// Baked light goes in as bounced light. It knows nothing about fine bumps, but every
// channel is one lamp and we know where that lamp is: so tilt the light by how much more
// (or less) the bump faces it than the flat surface does.
const LIGHT_MAPS = /* glsl */ `
vec3 roomL = vec3( 1.0 );
#if defined( RE_IndirectDiffuse ) && defined( USE_LIGHTMAP )
#ifdef USE_NORMALMAP
{
  vec3 a = roomTexel( lightMap ), b = roomTexel( roomB ), c = roomTexel( roomC );
  a *= vec3( roomTilt( lampAt[0] ), roomTilt( lampAt[1] ), roomTilt( lampAt[2] ) ); b *= vec3( roomTilt( lampAt[3] ), 1.0, roomTilt( lampAt[4] ) ); c *= vec3( roomTilt( lampAt[5] ), roomTilt( lampAt[6] ), roomTilt( lampAt[7] ) );
  roomL = mixA * a + mixB * b + mixC * c;
}
#else
roomL = roomLight();
#endif
// bounced light has picked up the room's own warmth, direct light hasn't: dim places are mostly bounce
float roomY = dot( roomL, vec3( 0.2126, 0.7152, 0.0722 ) );
roomL += roomLift;
irradiance += roomL * mix( vec3( 0.86, 0.77, 0.64 ), vec3( 1.0 ), smoothstep( 4.0 * roomSpec, 30.0 * roomSpec, roomY ) ) * PI;
#endif
#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness ) * roomGloss;
#ifdef USE_LIGHTMAP
radiance *= mix( min( 1.0, dot( roomL, vec3( 0.2126, 0.7152, 0.0722 ) ) / ( 20.0 * roomSpec ) ), 1.0, metalnessFactor * 0.6 );
#endif
#endif`;
const TILT = /* glsl */ `
#if defined( USE_LIGHTMAP ) && defined( USE_NORMALMAP )
uniform vec3 lampAt[8];
#define roomTilt( p ) clamp( ( max( dot( normal, normalize( ( viewMatrix * vec4( p, 1.0 ) ).xyz + vViewPosition ) ), 0.0 ) + 0.16 ) / ( max( dot( nonPerturbedNormal, normalize( ( viewMatrix * vec4( p, 1.0 ) ).xyz + vViewPosition ) ), 0.0 ) + 0.16 ), 0.3, 1.9 )
#endif`;

const NONE = { value: new THREE.Vector3() };
export class Room {
  scene = new THREE.Scene();
  level = Object.fromEntries(LIGHTS.map((l) => [l, 0])) as Record<Light, number>;
  tint = Object.fromEntries(LIGHTS.map((l) => [l, new THREE.Vector3(...FULL[l])])) as Record<Light, THREE.Vector3>;
  parts: Record<string, THREE.Object3D> = {};
  mats: Record<string, THREE.MeshStandardMaterial> = {};
  screen = document.createElement('canvas'); laptop = document.createElement('canvas');
  lift = { value: new THREE.Vector3() }; // light on the outside of the door once it's open: it was baked shut
  private mix: Record<string, { value: THREE.Matrix3 }> = {}; private spec = { value: 0.02 }; private bulbs = { value: [0, 0, 0, 0] };
  private scales!: Scales; private tex = new Map<string, THREE.Texture>(); look?: ImageBitmap; private env?: THREE.WebGLRenderTarget; private pmrem: THREE.PMREMGenerator; private cube: THREE.CubeCamera; private cubeRT: THREE.WebGLCubeRenderTarget;
  screenTex: THREE.CanvasTexture; laptopTex: THREE.CanvasTexture; mirror?: THREE.Mesh;

  constructor(private gl: THREE.WebGLRenderer, private base: string, private small: boolean, private progress: (n: number) => void) {
    this.pmrem = new THREE.PMREMGenerator(gl); this.cubeRT = new THREE.WebGLCubeRenderTarget(small ? 128 : 256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.cube = new THREE.CubeCamera(0.03, 12, this.cubeRT); this.cube.position.copy(at(1.45, 1.55, 1.35)); this.scene.add(this.cube);
    this.screen.width = 1280; this.screen.height = 756; this.laptop.width = 640; this.laptop.height = 412;
    const cv = (c: HTMLCanvasElement) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.repeat.set(1, -1); t.offset.set(0, 1); return t; };
    this.screenTex = cv(this.screen); this.laptopTex = cv(this.laptop); this.scene.background = new THREE.Color(0);
  }

  async load(signal: AbortSignal) {
    let done = 0;  const names = new Set<string>(); for (const s of Object.values(SURFACES)) { if (s.map) names.add(s.map); if (s.n) names.add(s.n); }
    const sheets: Sheet[] = ['shell', 'furn', 'props', 'models']; const total = names.size + 12 + 2 + 6 + 1; const tick = (n = 1) => { done += n; this.progress(Math.min(1, done / total)); };
    const image = async (url: string) => { const r = await fetch(url, { signal }); if (!r.ok) throw new Error(url + ' ' + r.status); const b = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); tick(); return b; };
    const max = this.gl.capabilities.getMaxAnisotropy();
    const jobs: Promise<unknown>[] = [image(this.base + 'look.png').then((b) => { this.look = b; }), fetch(this.base + 'light.json', { signal }).then((r) => r.json()).then((j) => { this.scales = j; tick(2); })];
    for (const n of names) jobs.push(image(`${this.base}${n}.webp`).then((b) => { const t = new THREE.Texture(b); t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = Math.min(8, max); t.colorSpace = n.endsWith('-n') ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.needsUpdate = true; this.tex.set(n, t); }));
    for (const s of sheets) for (const k of 'ABC') jobs.push(image(`${this.base}light-${s}-${k}-s.avif`).then((b) => { const t = new THREE.Texture(b); t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.channel = s === 'models' ? 0 : 1; t.anisotropy = 2; t.needsUpdate = true; this.tex.set(`light-${s}-${k}`, t); }));
    const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
    const glb = fetch(this.base + 'room.glb', { signal }).then((r) => r.arrayBuffer()).then((b) => { tick(4); return loader.parseAsync(b, ''); });
    jobs.push(glb); await Promise.all(jobs); if (signal.aborted) return;
    for (const s of sheets) for (const k of 'ABC') this.mix[s + k] = { value: new THREE.Matrix3() };
    const g = (await glb).scene; const made = new Map<string, THREE.MeshStandardMaterial>();
    g.traverse((o) => {
      const m = o as THREE.Mesh; if (!m.isMesh) return; let n: THREE.Object3D = m; while (n.parent && n.parent !== g && !n.userData.sheet) n = n.parent; const sheet = (n.userData.sheet || 'free') as Sheet | 'free'; const name = (m.material as THREE.Material).name; const key = sheet + ':' + name + (m.geometry.attributes.color ? ':c' : '') + (n.name.startsWith('i_door') ? ':door' : '');
      let mat = made.get(key); if (!mat) { mat = this.material(SURFACES[name] ?? {}, sheet, !!m.geometry.attributes.color && name.startsWith('p_'), n.name.startsWith('i_door')); mat.name = name; made.set(key, mat); this.mats[name] ??= mat; }
      m.material = mat; m.matrixAutoUpdate = false; m.updateMatrix(); if (name === 'mirror') this.mirror = m; if (mat.transparent) m.renderOrder = 2;
    });
    for (const c of g.children) { this.parts[c.name] = c; if (c.name.startsWith('i_door')) c.matrixAutoUpdate = true; }
    this.scene.add(g); tick(6);
  }

  // the small light maps open the room, the sharp ones replace them once it's running
  async sharpen(signal: AbortSignal) {
    if (this.small) return;
    for (const k of 'ABC') for (const s of ['shell', 'furn', 'props', 'models']) {
      const r = await fetch(`${this.base}light-${s}-${k}.avif`, { signal }); if (!r.ok) return; const b = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); if (signal.aborted) return;
      const t = this.tex.get(`light-${s}-${k}`)!; t.dispose(); (t.image as ImageBitmap).close(); t.image = b; t.needsUpdate = true;
    }
  }

  private material(s: Surface, sheet: Sheet | 'free', colors: boolean, door = false) {
    const m = new THREE.MeshStandardMaterial({ color: s.c ?? '#ffffff', roughness: s.r ?? 0.6, metalness: s.m ?? 0, vertexColors: colors }); if (s.double) m.side = THREE.DoubleSide; if (s.alpha) { m.transparent = true; m.opacity = s.alpha; m.depthWrite = false; }
    const place = (n: string, size?: [number, number]) => { const t = this.tex.get(n)!.clone(); t.needsUpdate = true; const [a, b] = size && size[0] ? size : [1, 1]; if (sheet !== 'models') { t.repeat.set(1 / a, 1 / b); t.offset.set(0, size && size[0] ? 1 - 1 / b : 0); } return t; };
    if (s.map) m.map = place(s.map, s.size); if (s.n) { m.normalMap = place(s.n, s.nsize); m.normalScale.set(s.ns ?? 1, -(s.ns ?? 1)); }
    if (s.glow === 'screen') { m.emissive.set(0xffffff); m.emissiveMap = this.screenTex; } if (s.glow === 'laptop') { m.emissive.set(0xffffff); m.emissiveMap = this.laptopTex; }
    if (s.glow === 'bulb') m.onBeforeCompile = (sh) => {
      sh.uniforms.bulbs = this.bulbs; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBulb;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBulb = (modelMatrix * vec4(position,1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vBulb; uniform float bulbs[4];').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = vBulb.y > 2.2 ? vec3(1.0,.8,.58)*bulbs[3] : vBulb.x < 1.0 ? vec3(1.0,.42,.46)*bulbs[2] : vec3(1.0,.74,.46)*( vBulb.z < -2.9 ? bulbs[1] : bulbs[0] );');
    };
    if (sheet !== 'free') {
      m.lightMap = this.tex.get(`light-${sheet}-A`)!; const b = this.tex.get(`light-${sheet}-B`)!, c = this.tex.get(`light-${sheet}-C`)!;
      m.onBeforeCompile = (sh) => { sh.uniforms.roomB = { value: b }; sh.uniforms.roomC = { value: c }; for (const k of 'ABC') sh.uniforms['mix' + k] = this.mix[sheet + k]; sh.uniforms.roomSpec = this.spec; sh.uniforms.roomLift = door ? this.lift : NONE; sh.uniforms.roomGloss = { value: 1 }; sh.uniforms.lampAt = { value: LAMPS }; sh.fragmentShader = sh.fragmentShader.replace('#include <lightmap_pars_fragment>', '#include <lightmap_pars_fragment>\nuniform float roomSpec; uniform float roomGloss; uniform vec3 roomLift;' + LIGHT_PARS + TILT).replace('#include <lights_fragment_maps>', LIGHT_MAPS); };
      m.customProgramCacheKey = () => 'room';
    } else if (s.glow === 'bulb') m.customProgramCacheKey = () => 'bulb';
    else { const k = { value: s.gloss ?? 1 }; m.onBeforeCompile = (sh) => { sh.uniforms.roomGloss = k; sh.fragmentShader = sh.fragmentShader.replace('#include <lightmap_pars_fragment>', '#include <lightmap_pars_fragment>\nuniform float roomGloss;').replace('#include <lights_fragment_maps>', '#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )\nradiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness ) * roomGloss;\n#endif'); }; m.customProgramCacheKey = () => 'free'; }
    return m;
  }

  // push the current light levels into every surface
  apply() {
    const sets: Record<string, Light[]> = { A: ['lamp0', 'lamp1', 'desk'], B: ['screen', 'led', 'moon'], C: ['main', 'closet', 'hall'] };
    for (const key in this.mix) { const sheet = key.slice(0, -1) as Sheet, k = key.slice(-1) as 'A' | 'B' | 'C', sc = this.scales[sheet][k], e = this.mix[key].value.elements; sets[k].forEach((l, i) => { const t = this.tint[l], v = this.level[l] * sc[i]; e[i * 3] = t.x * v; e[i * 3 + 1] = t.y * v; e[i * 3 + 2] = t.z * v; }); }
    const L = this.level; this.bulbs.value = [L.lamp0 * 9, L.lamp1 * 9, L.desk * 5, L.main * 7];
    this.mats.led?.emissive.setRGB(1, 0.93, 0.42).multiplyScalar(L.led * 3); this.mats.screen && (this.mats.screen.emissiveIntensity = 0.12 + L.screen * 1.15); this.mats.laptopscreen && (this.mats.laptopscreen.emissiveIntensity = 0.75);
    const sum = LIGHTS.reduce((a, l) => a + L[l] * this.tint[l].y * (l === 'moon' ? 0.2 : 1), 0); this.spec.value = 0.004 + 0.0028 * sum;
  }

  // look around from the middle of the room and use that as the reflection
  reflect() {
    const hide = [this.mirror].filter(Boolean) as THREE.Object3D[]; hide.forEach((o) => (o.visible = false)); const tm = this.gl.toneMapping; this.gl.toneMapping = THREE.NoToneMapping; this.cube.update(this.gl, this.scene); this.gl.toneMapping = tm; const old = this.env; this.env = this.pmrem.fromCubemap(this.cubeRT.texture); this.scene.environment = this.env.texture; old?.dispose(); hide.forEach((o) => (o.visible = true));
  }

  dispose() { this.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); const x = m.material as THREE.MeshStandardMaterial; x.map?.dispose(); x.normalMap?.dispose(); x.dispose(); } }); this.tex.forEach((t) => t.dispose()); this.env?.dispose(); this.cubeRT.dispose(); this.pmrem.dispose(); this.screenTex.dispose(); this.laptopTex.dispose(); }
}
