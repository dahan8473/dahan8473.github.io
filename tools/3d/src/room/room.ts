import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { FULL, LIGHTS, SURFACES, type Light, type Surface } from './surfaces';

export type Sheet = 'shell' | 'furn' | 'props' | 'models';
type Scales = Record<Sheet, Record<'A' | 'B' | 'C' | 'E', [number, number, number]>>;

// Blender's x,y,z in metres to three's x,y,z.
export const at = (x: number, y: number, z: number) => new THREE.Vector3(x, z, -y);

// where each lamp hangs, for the bumps: lamp0 lamp1 desk screen moon main closet hall
const LAMPS = [[3.27, 1.565, 1.035], [3.27, 4.08, 1.035], [0.3, 3.9, 1.28], [0.149, 3.116, 1.08], [1.785, 4.395, 1.42], [2.29, 0.743, 2.313], [2.25, -0.26, 1.98], [0.424, -1.24, 1.05]].map((p) => at(p[0], p[1], p[2]));
const LIGHT_PARS = /* glsl */ `
varying vec3 vRoom; uniform vec4 itemAt[ 8 ]; uniform float itemGone[ 8 ]; uniform float roomStain;
#ifdef USE_LIGHTMAP
uniform sampler2D roomB; uniform sampler2D roomC; uniform mat3 mixA; uniform mat3 mixB; uniform mat3 mixC;
#ifdef ROOM_S
uniform sampler2D roomS;
#endif
// stored as log2( 1 + 400 x ): 8 bits hold a lamp and a dark corner. Reading half a pixel to the side, at random, turns the last steps into grain.
float roomHash( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }
vec3 roomTexel( sampler2D t ) { vec2 j = ( vec2( roomHash( gl_FragCoord.xy ), roomHash( gl_FragCoord.yx + 47.0 ) ) - 0.5 ) * 1.1 / vec2( textureSize( t, 0 ) ); return ( exp2( texture2D( t, vLightMapUv + j ).rgb * 8.647458 ) - 1.0 ) * 0.0025; }
// The room was baked without the things you can take. Their shadows are a second map: near each one, it fades out as that thing leaves.
vec3 roomShade() {
#ifdef ROOM_S
  float w = 1e-5, g = 0.0; for ( int i = 0; i < 8; i ++ ) { vec3 d = ( vRoom - itemAt[ i ].xyz ) / itemAt[ i ].w; float k = 1.0 / ( 0.04 + dot( d, d ) ); k *= k; w += k; g += k * itemGone[ i ]; }
  return mix( texture2D( roomS, vLightMapUv ).rgb, vec3( 1.0 ), g / w );
#else
  return vec3( 1.0 );
#endif
}
#endif`;
const MIRROR = /* glsl */ `#include <envmap_physical_pars_fragment>
#ifdef USE_ENVMAP
// one picture of the room, taken from its middle, bent so that reflections land where the walls really are
vec3 roomMirror( vec3 view, vec3 n, float rough ) {
  vec3 v = normalize( mix( reflect( - view, n ), n, rough * rough * rough * rough ) ); v = inverseTransformDirection( v, viewMatrix );
  if ( vRoom.z < 0.02 ) { vec3 q = 1.0 / ( v + vec3( 1e-5 ) ), a = ( vec3( 3.45, 2.413, 0.0 ) - vRoom ) * q, b = ( vec3( 0.0, 0.0, -4.34 ) - vRoom ) * q; vec3 m = max( a, b ); v = vRoom + v * max( 0.05, min( m.x, min( m.y, m.z ) ) ) - vec3( 1.45, 1.35, -1.55 ); }
  return textureCubeUV( envMap, normalize( envMapRotation * v ), rough ).rgb * envMapIntensity;
}
#endif`;
// Baked light goes in as bounced light. It knows nothing about fine bumps, but every
// channel is one lamp and we know where that lamp is: so tilt the light by how much more
// (or less) the bump faces it than the flat surface does.
const LIGHT_MAPS = /* glsl */ `
vec3 roomL = vec3( 1.0 );
#if defined( RE_IndirectDiffuse ) && defined( USE_LIGHTMAP )
{
  vec3 a = roomTexel( lightMap ) * roomShade(), b = roomTexel( roomB ), c = roomTexel( roomC );
  // the navy pillow was baked onto the white one: when it floats off, light its old spot like the pillow around it
  a = max( a, vec3( 0.22, 1.5, 0.0 ) * roomStain * smoothstep( 0.53, 0.56, vRoom.y ) * smoothstep( 0.42, 0.3, length( ( vRoom - vec3( 3.05, 0.58, -2.36 ) ) * vec3( 1.1, 1.6, 0.95 ) ) ) );
  a.z *= mix( 0.15, 1.0, smoothstep( 0.55, 0.78, vRoom.y ) * smoothstep( 1.1, 2.3, - vRoom.z ) ); // the photos show none of the desk lamp below the desk or at the far end
#ifdef USE_NORMALMAP
  a *= vec3( roomTilt( lampAt[0] ), roomTilt( lampAt[1] ), roomTilt( lampAt[2] ) ); b *= vec3( roomTilt( lampAt[3] ), 1.0, roomTilt( lampAt[4] ) ); c *= vec3( roomTilt( lampAt[5] ), roomTilt( lampAt[6] ), roomTilt( lampAt[7] ) );
#endif
  roomL = mixA * a + mixB * b + mixC * c + roomLift;
}
float roomY = dot( roomL, vec3( 0.2126, 0.7152, 0.0722 ) );
// bounced light has picked up a little of the room's own warmth
roomL *= mix( vec3( 1.06, 0.985, 0.90 ), vec3( 1.0 ), smoothstep( 4.0 * roomSpec, 30.0 * roomSpec, roomY ) );
// An eye, or a phone, evens out a lamp and a dark corner. Doing it to the light and not the picture keeps every surface as crisp as it was.
roomL *= pow( ( roomY + 0.02 * roomSpec ) / ( roomEven.y * roomSpec ), roomEven.x - 1.0 );
irradiance += roomL * PI * ( 1.0 + roomFuzz * pow( 1.0 - saturate( dot( geometryViewDir, geometryNormal ) ), 3.0 ) );
#endif
#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
vec3 roomR = roomMirror( geometryViewDir, geometryNormal, material.roughness ) * roomGloss;
#ifdef USE_LIGHTMAP
roomR *= mix( min( 1.0, roomY / ( 12.0 * roomSpec ) + 0.06 ), 1.0, max( metalnessFactor * 0.6, roomCoat * 0.7 ) );
#endif
radiance += roomR;
#endif`;
const TILT = /* glsl */ `
#if defined( USE_LIGHTMAP ) && defined( USE_NORMALMAP )
uniform vec3 lampAt[8];
#define roomTilt( p ) clamp( ( max( dot( normal, normalize( ( viewMatrix * vec4( p, 1.0 ) ).xyz + vViewPosition ) ), 0.0 ) + 0.16 ) / ( max( dot( nonPerturbedNormal, normalize( ( viewMatrix * vec4( p, 1.0 ) ).xyz + vViewPosition ) ), 0.0 ) + 0.16 ), 0.3, 1.9 )
#endif`;
// Close-up detail from scans: red and green are the bump, blue is light and dark around one half.
const DETAIL_MAP = /* glsl */ `#include <map_fragment>
#ifdef ROOM_D
vec3 roomDt = texture2D( detailMap, vDetail ).rgb; diffuseColor.rgb *= mix( 1.0, roomDt.b * 2.0, detailK.y );
#endif`;
const ROUGH = /* glsl */ `
float roughnessFactor = roughness;
#ifdef ROOM_X
vec3 roomPk = texture2D( normalMap, vNormalMapUv ).rgb; roughnessFactor = mix( roomPk.b, 1.0, roughness );
#endif
#ifdef ROOM_D
roughnessFactor = clamp( roughnessFactor * ( 1.0 + ( 0.5 - roomDt.b ) * 0.7 * detailK.y ), 0.03, 1.0 );
#endif`;
const BUMP = /* glsl */ `
#ifdef USE_NORMALMAP_TANGENTSPACE
{
  vec2 k = vec2( 0.0 );
#if defined( ROOM_X )
  k = ( roomPk.rg * 2.0 - 1.0 ) * normalScale;
#elif defined( ROOM_N )
  k = ( texture2D( normalMap, vNormalMapUv ).xy * 2.0 - 1.0 ) * normalScale;
#endif
#ifdef ROOM_D
  k += ( roomDt.rg * 2.0 - 1.0 ) * vec2( detailK.x, - detailK.x );
#endif
  normal = normalize( tbn * vec3( k, sqrt( max( 0.08, 1.0 - dot( k, k ) ) ) ) );
}
#endif`;
const GLASS = /* glsl */ `#ifdef ROOM_GLASS
diffuseColor.a = mix( diffuseColor.a, min( 1.0, diffuseColor.a + 0.42 ), pow( 1.0 - saturate( abs( dot( normalize( vViewPosition ), normal ) ) ), 2.5 ) );
#endif
#include <opaque_fragment>`;

const NONE = { value: new THREE.Vector3() };
export class Room {
  scene = new THREE.Scene();
  level = Object.fromEntries(LIGHTS.map((l) => [l, 0])) as Record<Light, number>;
  tint = Object.fromEntries(LIGHTS.map((l) => [l, new THREE.Vector3(...FULL[l])])) as Record<Light, THREE.Vector3>;
  parts: Record<string, THREE.Object3D> = {};
  mats: Record<string, THREE.MeshStandardMaterial> = {};
  screen = document.createElement('canvas'); laptop = document.createElement('canvas');
  even = { value: new THREE.Vector2(0.57, 8) }; itemAt = { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, -9, 0, 0.3)) }; itemGone = { value: new Array(8).fill(0) as number[] }; stain = { value: 0 };
  list = document.createElement('canvas'); listTex: THREE.CanvasTexture; empty = false;
  lift = { value: new THREE.Vector3() }; // light on the outside of the door once it's open: it was baked shut
  private mix: Record<string, { value: THREE.Matrix3 }> = {}; private spec = { value: 0.02 }; private bulbs = { value: [0, 0, 0, 0] };
  private bare!: { value: THREE.Texture }; private scales!: Scales; private tex = new Map<string, THREE.Texture>(); look?: ImageBitmap; private env?: THREE.WebGLRenderTarget; private pmrem: THREE.PMREMGenerator; private cube: THREE.CubeCamera; private cubeRT: THREE.WebGLCubeRenderTarget;
  screenTex: THREE.CanvasTexture; laptopTex: THREE.CanvasTexture; mirror?: THREE.Mesh;

  constructor(private gl: THREE.WebGLRenderer, private base: string, private small: boolean, private progress: (n: number) => void) {
    this.pmrem = new THREE.PMREMGenerator(gl); this.cubeRT = new THREE.WebGLCubeRenderTarget(small ? 128 : 256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.cube = new THREE.CubeCamera(0.03, 12, this.cubeRT); this.cube.position.copy(at(1.45, 1.55, 1.35)); this.scene.add(this.cube);
    this.screen.width = 1280; this.screen.height = 756; this.laptop.width = 640; this.laptop.height = 412;
    const cv = (c: HTMLCanvasElement) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.repeat.set(1, -1); t.offset.set(0, 1); return t; };
    this.screenTex = cv(this.screen); this.laptopTex = cv(this.laptop); this.scene.background = new THREE.Color(0); this.list.width = 512; this.list.height = 716; this.listTex = new THREE.CanvasTexture(this.list); this.listTex.colorSpace = THREE.SRGBColorSpace; this.listTex.anisotropy = 8; this.listTex.flipY = false;
  }

  later: string[] = [];
  async detail(signal: AbortSignal) {
    await Promise.all(this.later.splice(0).map(async (n) => { const r = await fetch(`${this.base}${n}.avif`, { signal }); if (!r.ok) return; const b = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); const t = this.tex.get(n)!; t.dispose(); t.image = b as never; t.needsUpdate = true; }));
  }
  async load(signal: AbortSignal) {
    let done = 0;  const names = new Set<string>(); for (const s of Object.values(SURFACES)) { if (s.map) names.add(s.map); if (s.n) names.add(s.n); if (s.d) names.add('d-' + s.d[0]); if (s.x) { names.add('x-' + s.x); names.add('x-' + s.x + '-n'); } }
    const sheets: Sheet[] = ['shell', 'furn', 'props', 'models']; const small = (n: string) => n.startsWith('d-') || (n.startsWith('x-') && n.endsWith('-n')); const total = [...names].filter((n) => !small(n)).length + 12 + 3 + 2 + 6 + 1; const tick = (n = 1) => { done += n; this.progress(Math.min(1, done / total)); };
    const image = async (url: string) => { const r = await fetch(url, { signal }); if (!r.ok) throw new Error(url + ' ' + r.status); const b = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); tick(); return b; };
    const max = this.gl.capabilities.getMaxAnisotropy();
    const jobs: Promise<unknown>[] = [image(this.base + 'look.png').then((b) => { this.look = b; }), fetch(this.base + 'light.json', { signal }).then((r) => r.json()).then((j) => { this.scales = j; tick(2); })];
    const setup = (t: THREE.Texture, n: string) => { t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = Math.min(8, max); t.colorSpace = n.endsWith('-n') || n.startsWith('d-') ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.needsUpdate = true; this.tex.set(n, t); };
    // the room opens without its smallest bumps; they arrive a moment later in detail()
    for (const n of names) { if (small(n)) { const c = document.createElement('canvas'); c.width = c.height = 1; const g = c.getContext('2d')!; g.fillStyle = n.startsWith('x-') ? 'rgb(128,128,190)' : 'rgb(128,128,128)'; g.fillRect(0, 0, 1, 1); setup(new THREE.Texture(c), n); this.later.push(n); } else jobs.push(image(`${this.base}${n}.webp`).then((b) => setup(new THREE.Texture(b), n))); }
    for (const s of sheets) for (const k of 'ABC') jobs.push(image(`${this.base}light-${s}-${k}-s.avif`).then((b) => { const t = new THREE.Texture(b); t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.channel = 1; t.anisotropy = 2; t.needsUpdate = true; this.tex.set(`light-${s}-${k}`, t); }));
    for (const s of ['shell', 'furn', 'props']) jobs.push(image(`${this.base}light-${s}-S.avif`).then((b) => { const t = new THREE.Texture(b); t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.channel = 1; t.needsUpdate = true; this.tex.set(`light-${s}-S`, t); }));
    const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
    const glb = fetch(this.base + 'room.glb', { signal }).then((r) => r.arrayBuffer()).then((b) => { tick(4); return loader.parseAsync(b, ''); });
    jobs.push(glb); await Promise.all(jobs); if (signal.aborted) return;
    for (const s of sheets) for (const k of 'ABC') this.mix[s + k] = { value: new THREE.Matrix3() }; this.bare = { value: this.tex.get('light-shell-C')! };
    const g = (await glb).scene; const made = new Map<string, THREE.MeshStandardMaterial>();
    g.traverse((o) => {
      const m = o as THREE.Mesh; if (!m.isMesh) return; let n: THREE.Object3D = m; while (n.parent && n.parent !== g && !n.userData.sheet) n = n.parent; const sheet = (n.userData.sheet || 'free') as Sheet | 'free'; const name = (m.material as THREE.Material).name.replace(/\.\d+$/, ''); const key = sheet + ':' + name + (m.geometry.attributes.color ? ':c' : '') + (n.name.startsWith('i_door') ? ':door' : n.name === 'i_pillow' ? ':navy' : '');
      let mat = made.get(key); if (!mat) { mat = this.material(n.name === 'i_pillow' ? { ...SURFACES[name], gain: [0.42, 0.36, 0.3] } : SURFACES[name] ?? {}, sheet, !!m.geometry.attributes.color && /^[pfx]_/.test(name), n.name.startsWith('i_door')); mat.name = name; made.set(key, mat); this.mats[name] ??= mat; }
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
    const m = new THREE.MeshStandardMaterial({ color: s.c ?? '#ffffff', roughness: s.r ?? 0.6, metalness: s.m ?? 0, vertexColors: colors }); if (s.gain) m.color.setRGB(...s.gain); if (s.double) m.side = THREE.DoubleSide; if (s.alpha) { m.transparent = true; m.opacity = s.alpha; m.depthWrite = false; }
    const place = (n: string, size?: [number, number]) => { const t = this.tex.get(n)!.clone(); t.needsUpdate = true; const [a, b] = size && size[0] ? size : [1, 1]; if (sheet !== 'models') { t.repeat.set(1 / a, 1 / b); t.offset.set(0, size && size[0] ? 1 - 1 / b : 0); } return t; };
    const defs: Record<string, string> = {}; m.defines = Object.assign(m.defines ?? {}, defs); const def = (k: string) => { m.defines![k] = ''; };
    if (s.map) m.map = place(s.map, s.size); if (s.n) { m.normalMap = place(s.n, s.nsize); m.normalScale.set(s.ns ?? 1, -(s.ns ?? 1)); def('ROOM_N'); }
    if (s.x) { m.map = this.tex.get('x-' + s.x)!; m.normalMap = this.tex.get('x-' + s.x + '-n')!; m.normalScale.set(s.ns ?? 1, -(s.ns ?? 1)); def('ROOM_X'); }
    if (s.d) { def('ROOM_D'); m.normalMap ??= this.tex.get('d-' + s.d[0])!; }
    if (s.alpha) def('ROOM_GLASS'); const list = !s.map && !s.x && !s.c && s.r === 0.85 && !s.d; if (list) m.map = this.listTex;
    if (s.glow === 'screen') { m.emissive.set(0xffffff); m.emissiveMap = this.screenTex; } if (s.glow === 'laptop') { m.emissive.set(0xffffff); m.emissiveMap = this.laptopTex; }
    if (s.glow === 'bulb') m.onBeforeCompile = (sh) => {
      sh.uniforms.bulbs = this.bulbs; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBulb;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBulb = (modelMatrix * vec4(position,1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vBulb; uniform float bulbs[4];').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = vBulb.y > 2.2 ? vec3(1.0,.8,.58)*bulbs[3] : vBulb.x < 1.0 ? vec3(1.0,.42,.46)*bulbs[2] : vec3(1.0,.74,.46)*( vBulb.z < -2.9 ? bulbs[1] : bulbs[0] );');
    };
    const detail = { value: s.d ? this.tex.get('d-' + s.d[0])! : null }, dk = { value: new THREE.Vector2(s.d?.[2] ?? 0, s.d?.[3] ?? 0) }, dm = { value: 1 / (s.d?.[1] ?? 1) }, k = { value: s.gloss ?? 1 }, fuzz = { value: s.fuzz ?? 0 }, coat = { value: s.coat ?? 0 };
    const common = (sh: THREE.WebGLProgramParametersWithUniforms) => {
      Object.assign(sh.uniforms, { detailMap: detail, detailK: dk, detailM: dm, roomGloss: k, roomFuzz: fuzz, roomCoat: coat, itemAt: this.itemAt, itemGone: this.itemGone, roomStain: this.stain });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRoom; varying vec2 vDetail; uniform float detailM;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRoom = ( modelMatrix * vec4( position, 1.0 ) ).xyz;\n#ifdef ROOM_D\nvDetail = uv * detailM;\n#endif');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vDetail; uniform sampler2D detailMap; uniform vec2 detailK; uniform float roomGloss; uniform float roomFuzz; uniform float roomCoat;').replace('#include <map_fragment>', DETAIL_MAP).replace('#include <roughnessmap_fragment>', ROUGH).replace('#include <normal_fragment_maps>', BUMP).replace('#include <opaque_fragment>', GLASS).replace('#include <envmap_physical_pars_fragment>', MIRROR);
    };
    if (sheet !== 'free') {
      m.lightMap = this.tex.get(`light-${sheet}-A`)!; const b = this.tex.get(`light-${sheet}-B`)!, c = this.tex.get(`light-${sheet}-C`)!, sd = this.tex.get(`light-${sheet}-S`); if (sd) def('ROOM_S');
      m.onBeforeCompile = (sh) => { common(sh); sh.uniforms.roomB = { value: b }; sh.uniforms.roomC = sheet === 'shell' ? this.bare : { value: c }; if (sd) sh.uniforms.roomS = { value: sd }; for (const q of 'ABC') sh.uniforms['mix' + q] = this.mix[sheet + q]; Object.assign(sh.uniforms, { roomSpec: this.spec, roomEven: this.even, roomLift: door ? this.lift : NONE, lampAt: { value: LAMPS } }); sh.fragmentShader = sh.fragmentShader.replace('#include <lightmap_pars_fragment>', '#include <lightmap_pars_fragment>\nuniform float roomSpec; uniform vec2 roomEven; uniform vec3 roomLift;' + LIGHT_PARS + TILT).replace('#include <lights_fragment_maps>', LIGHT_MAPS); };
      m.customProgramCacheKey = () => 'room';
    } else if (s.glow === 'bulb') m.customProgramCacheKey = () => 'bulb';
    else { m.onBeforeCompile = (sh) => { common(sh); sh.fragmentShader = sh.fragmentShader.replace('#include <lightmap_pars_fragment>', '#include <lightmap_pars_fragment>' + LIGHT_PARS).replace('#include <lights_fragment_maps>', LIGHT_MAPS); }; m.customProgramCacheKey = () => 'free'; }
    return m;
  }

  // the last room was baked on its own, with nothing in it: its picture is fetched ahead and takes the place of the shell's third one
  private bareTex?: THREE.Texture; private bareWait?: Promise<void>;
  strip(signal: AbortSignal) { return (this.bareWait ??= fetch(`${this.base}light-shell-E${this.small ? '-s' : ''}.avif`, { signal }).then((r) => r.blob()).then((b) => createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })).then((b) => { const t = (this.bareTex = this.tex.get('light-shell-C')!.clone()); t.source = new THREE.Source(b); t.needsUpdate = true; this.tex.set('light-shell-E', t); })); }
  bareRoom(on: boolean) { this.empty = on && !!this.bareTex; this.bare.value = this.empty ? this.bareTex! : this.tex.get('light-shell-C')!; }

  // push the current light levels into every surface
  apply() {
    const sets: Record<string, Light[]> = { A: ['lamp0', 'lamp1', 'desk'], B: ['screen', 'led', 'moon'], C: ['main', 'closet', 'hall'] };
    for (const key in this.mix) { const sheet = key.slice(0, -1) as Sheet, k = key.slice(-1) as 'A' | 'B' | 'C'; if (this.empty && sheet === 'shell') { const e = this.mix[key].value.elements, sc = this.scales.shell.E; (['main', 'moon', 'hall'] as Light[]).forEach((l, i) => { const t = this.tint[l], v = k === 'C' ? this.level[l] * sc[i] : 0; e[i * 3] = t.x * v; e[i * 3 + 1] = t.y * v; e[i * 3 + 2] = t.z * v; }); continue; } const sc = this.scales[sheet][k], e = this.mix[key].value.elements; sets[k].forEach((l, i) => { const t = this.tint[l], v = this.level[l] * sc[i]; e[i * 3] = t.x * v; e[i * 3 + 1] = t.y * v; e[i * 3 + 2] = t.z * v; }); }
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
