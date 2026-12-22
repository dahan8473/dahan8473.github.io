// The room: /3d/room.js. David's real bedroom, measured from photos and rebuilt in Blender.
import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { Film } from '../room/film';
import { Room, at } from '../room/room';
import { Sound } from '../room/sound';
import { LIGHTS, type Light, type Mood } from '../room/surfaces';
import { SOLID, SUITCASE, THINGS, TRACKS, type Thing } from '../room/things';
import { Walk } from '../room/walk';

const BASE = '/room/files/'; // made by the Blender build, not by Vite, so they live next to the page
// Each time you leave by the door you walk back into the same room, with something changed.
const MOODS: (Mood & { say: string; screen: string[] })[] = [
  { on: { lamp0: 1, lamp1: 1, desk: 1, screen: 0.62, led: 1, moon: 0.35 }, exposure: 1.23, say: '', screen: ['whoami', 'David Liu', '4th-year software engineering, Western University', 'Founder and president of Tethos'] },
  { on: { desk: 1, screen: 1, led: 1, moon: 0.4 }, exposure: 1.9, say: 'Someone left the computer on.', screen: ['cat tethos.txt', 'A student-run nonprofit dev studio.', '100+ devs, 2 chapters, 20+ projects shipped', '$500k+ saved for nonprofits'] },
  { on: { moon: 5 }, exposure: 6.5, say: 'The power is out. The suitcase has moved.', screen: ['', '', '', ''] },
  { on: { closet: 1, moon: 0.5 }, exposure: 1.7, say: 'The closet light is on.', screen: ['open kunlun', 'A bilingual clothing brand', 'built on Shan Hai Jing mythology', ''] },
  { on: { main: 1, lamp0: 1, lamp1: 1, screen: 0.6, led: 1, desk: 1, moon: 0.2 }, exposure: 0.74, say: 'Everything is on.', screen: ['uptime', 'You walked around my room for a while.', 'Thanks for coming in.', ''] }
];
const MENU: [string, string, string][] = [['Projects', '/projects/', 'What I built, with the code'], ['Tethos', '/tethos/', 'The nonprofit dev studio I founded'], ['Kunlun', '/kunlun/', 'My clothing label'], ['Hobbies', '/hobbies/', 'Guitar, Muay Thai, hikes, photos'], ['Resume', '/resume/', 'Every line has the story behind it'], ['Message me', '/messages/', 'It goes to my phone']];

export function mount(el: HTMLElement, opt: { progress?: (n: number) => void; ready?: () => void; fail?: (why: string) => void } = {}): (() => void) & { enter?: () => void; api?: unknown } {
  const ac = new AbortController(); const touch = matchMedia('(pointer: coarse)').matches; const small = touch || Math.min(screen.width, screen.height) < 700; const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ui = document.createElement('div'); ui.className = 'rm-ui';
  ui.innerHTML = `<i class="rm-dot" aria-hidden="true"></i><div class="rm-hover" aria-hidden="true"></div><div class="rm-say" role="status"></div><div class="rm-card" hidden><b></b><p></p><p class="rm-links"><a class="ln" href="#"></a><button type="button" class="ln rm-close">Close</button></p></div><nav class="rm-screen" aria-label="Computer" hidden><p class="rm-prompt">davidliu.work</p><ul>${MENU.map(([a, h, d]) => `<li><a href="${h}"><b>${a}</b><span>${d}</span></a></li>`).join('')}</ul><button type="button" class="rm-back">Step back</button></nav>`;
  const $ = <T extends HTMLElement>(q: string) => ui.querySelector(q) as T; const dot = $('.rm-dot'), hover = $('.rm-hover'), say = $('.rm-say'), card = $('.rm-card'), panel = $('.rm-screen');
  let gl: THREE.WebGLRenderer; try { gl = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', stencil: false }); } catch { opt.fail?.('This browser can’t show 3D.'); return () => {}; }
  gl.outputColorSpace = THREE.LinearSRGBColorSpace; gl.info.autoReset = false; const cv = gl.domElement; cv.className = 'rm-canvas'; cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'A walkable 3D model of David’s bedroom at night'); el.append(cv, ui);
  const cam = new THREE.PerspectiveCamera(62, 1, 0.03, 14); const film = new Film(gl, small ? 0 : 4, !small); film.grain = calm ? 0 : 1; const sound = new Sound(); const walk = new Walk(cv); const room = new Room(gl, BASE, small, (n) => opt.progress?.(n));
  const top = Math.min(devicePixelRatio || 1, small ? 1.5 : 1.75); let dpr = top, raf = 0, last = 0, time = 0, alive = true, inside = false, loop = 0, dirty = 1, focus: null | { from: THREE.Vector3; q: THREE.Quaternion; t: number; out: boolean } = null, doorA = 0, doorT = 0, through = 0, sel: Thing | null = null, hot: Thing | null = null, track = -1, mirror: Reflector | null = null, sayT = 0, slow = 0, slowN = 0, last90 = 0, raised = 0, frames = 0, expo = 1.23, blink = 0, reflectAt = 0, held: null | (() => void) = null, sharp = false, idle = 0, hinted = false;
  const goal = Object.fromEntries(LIGHTS.map((l) => [l, 0])) as Record<Light, number>; const boxes = THINGS.map((t) => ({ t, b: new THREE.Box3(new THREE.Vector3(t.box[0], t.box[4], -t.box[3]), new THREE.Vector3(t.box[1], t.box[5], -t.box[2])).expandByScalar(t.far ? 0 : 0.02) }));
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(); let mx = 0, my = 0, mouse = false; const door = new THREE.Group(), painting = new THREE.Group(), suitcase = new THREE.Group(), under = new THREE.Group(); // things that move, each turning about its own middle

  const speak = (t: string, ms = 5200) => { say.textContent = t; say.classList.toggle('on', !!t); clearTimeout(sayT); if (t) sayT = window.setTimeout(() => say.classList.remove('on'), ms); };
  const mood = (i: number, now = false) => { const m = MOODS[i % MOODS.length]; for (const l of LIGHTS) { goal[l] = m.on[l] ?? 0; if (now) room.level[l] = goal[l]; } expo = m.exposure; if (now) film.exposure = expo; dirty = 1; draw(); };
  const flip = (l: Light, on = MOODS[loop % MOODS.length].on[l] || 1) => { goal[l] = goal[l] > 0 ? 0 : on; sound.click(); const lit = LIGHTS.reduce((a, k) => a + (goal[k] ? { lamp0: 1, lamp1: 1, desk: 0.35, screen: 0.12, led: 0.2, moon: 0.05, main: 2.2, closet: 0.4, hall: 0 }[k] : 0), 0); expo = 0.7 + 2.5 / (1 + lit * 2.1); };

  function draw() {
    const g = room.screen.getContext('2d')!, w = room.screen.width, h = room.screen.height, m = MOODS[loop % MOODS.length]; const off = !goal.screen; g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    if (!off) {
      const bg = g.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, '#0a1a4a'); bg.addColorStop(1, '#16377c'); g.fillStyle = bg; g.fillRect(0, 0, w, h);
      if (!focus) { g.fillStyle = 'rgba(4,8,22,.9)'; g.fillRect(0, 0, w, 34); g.font = '500 19px Geist, system-ui, sans-serif'; g.fillStyle = '#d5deef'; g.fillText('davidliu.work', 16, 23); const d = new Date(); g.textAlign = 'right'; g.fillText(d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }), w - 16, 23); g.textAlign = 'left';
      g.font = '28px ui-monospace, Menlo, monospace'; m.screen.forEach((s, i) => { if (!s) return; g.fillStyle = i ? '#c6d6fb' : '#8be8ab'; g.fillText((i ? '' : '$ ') + s, 44, 98 + i * 46); }); g.fillStyle = '#8be8ab'; g.fillText('$ ls', 44, 326); g.fillStyle = '#c6d6fb'; MENU.forEach(([a], i) => g.fillText(a.toLowerCase().replace(' ', '-') + '/', 44 + (i % 3) * 330, 372 + Math.floor(i / 3) * 46)); g.fillStyle = '#8be8ab'; g.fillText('$ ' + (blink ? '▋' : ''), 44, 480); }
    }
    room.screenTex.needsUpdate = true; const l = room.laptop.getContext('2d')!; l.fillStyle = '#0c0d10'; l.fillRect(0, 0, 640, 412); if (goal.screen || loop % 5 === 0) { l.fillStyle = '#e8e8ea'; l.font = '500 30px Geist, system-ui, sans-serif'; l.fillText('Ask me anything', 40, 78); l.fillStyle = 'rgba(255,255,255,.1)'; l.beginPath(); l.roundRect(40, 312, 560, 56, 28); l.fill(); l.fillStyle = 'rgba(255,255,255,.5)'; l.font = '22px Geist, system-ui, sans-serif'; l.fillText('Message the head', 66, 348); } room.laptopTex.needsUpdate = true;
  }

  const lock = () => { if (touch || !inside || walk.locked) return; try { const p = cv.requestPointerLock() as unknown as Promise<void> | undefined; p?.catch?.(() => {}); } catch { /* drag to look instead */ } };
  const close = () => { sel = null; card.hidden = true; };
  function open(t: Thing, text = t.text ?? '') { sel = t; card.hidden = false; card.querySelector('b')!.textContent = t.name; card.querySelector('p')!.textContent = text; const a = card.querySelector('a')!; a.hidden = !t.href; if (t.href) { a.href = t.href; a.textContent = t.go ?? 'Open'; } if (walk.locked) document.exitPointerLock(); }
  const dead = () => loop % MOODS.length === 2;
  function use(t: Thing) {
    if (dead() && (t.act === 'monitor' || t.act === 'closet' || (t.act && t.act in goal) || t.id === 'laptop')) { sound.click(); close(); speak('Nothing.', 1600); return; }
    if (t.act === 'lamp0' || t.act === 'lamp1' || t.act === 'desk' || t.act === 'main' || t.act === 'led') { flip(t.act); close(); return; }
    if (t.act === 'closet') { flip('closet'); open(t); return; }
    if (t.act === 'door') { close(); hinted = true; if (doorT) { doorT = 0; walk.doorOpen = false; sound.latch(); goal.hall = 0; } else { doorT = 1; walk.doorOpen = true; sound.door(); goal.hall = 1; speak('Go on through.', 3500); } return; }
    if (t.act === 'monitor') { close(); if (!goal.screen) { goal.screen = 1; draw(); } sound.tap(); if (document.pointerLockElement) document.exitPointerLock(); focus = { from: cam.position.clone(), q: cam.quaternion.clone(), t: 0, out: false }; draw(); walk.enabled = false; walk.target = null; return; }
    if (t.act === 'guitar') { const n = (track + 1) % (TRACKS.length + 1); track = n; if (n === TRACKS.length) { sound.stop(); track = -1; open(t, 'Stopped. Pick it up again to start over.'); return; } sound.start(); sound.play(TRACKS[n].src, () => { track = -1; }); open(t, `${TRACKS[n].title}. ${n ? 'Pick it up again for the next one.' : t.text + ' Pick it up again for the next one.'}`); return; }
    sound.tap(); open(t);
  }
  const back = () => { if (!focus || focus.out) return; panel.hidden = true; focus.out = true; focus.t = 0; lock(); };
  function pick(cx: number, cy: number): Thing | null {
    const r = cv.getBoundingClientRect(); ndc.set(cx < 0 ? 0 : ((cx - r.left) / r.width) * 2 - 1, cx < 0 ? 0 : -((cy - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, cam); let best: Thing | null = null, bd = 1e9; const p = new THREE.Vector3(); for (const { t, b } of boxes) { if (t.id === 'suitcase') { const q = new THREE.Box3().setFromObject(suitcase); if (!ray.ray.intersectBox(q, p)) continue; } else if (!ray.ray.intersectBox(b, p)) continue; const d = p.distanceTo(cam.position); if (d < bd && d < (t.far ?? 3.4)) { bd = d; best = t; } } return best;
  }
  walk.onStep = () => sound.step();
  walk.onTap = (cx, cy, touched) => {
    if (focus) return; const t = pick(cx, cy); if (t) { if (sel === t && t.act !== 'guitar' && !['lamp0', 'lamp1', 'desk', 'main', 'led', 'door', 'closet', 'monitor'].includes(t.act ?? '')) close(); else use(t); return; } if (sel) { close(); lock(); return; } if (cx < 0) return; if (!touched) { lock(); return; }
    const o = ray.ray.origin, d = ray.ray.direction; if (d.y < -0.05) { const k = -o.y / d.y; const x = o.x + d.x * k, y = -(o.z + d.z * k); if (k < 7) walk.target = { x: Math.max(0.17, Math.min(3.28, x)), y: Math.max(walk.doorOpen ? -2.2 : -1.24, Math.min(4.17, y)) }; }
  };
  const s = { signal: ac.signal }; cv.addEventListener('pointermove', (e) => { mx = e.clientX; my = e.clientY; mouse = e.pointerType === 'mouse'; }, s); cv.addEventListener('pointerleave', () => (mouse = false), s); $('.rm-close').addEventListener('click', () => { close(); lock(); }, s); document.addEventListener('pointerlockchange', () => ui.classList.toggle('locked', document.pointerLockElement === cv), s); $('.rm-back').addEventListener('click', back, s);
  addEventListener('keydown', (e) => { if (!inside) return; if (e.code === 'Escape') { if (focus) back(); else close(); } if (e.code === 'Enter' && hot && !focus && !(e.target as HTMLElement).closest?.('a,button')) use(hot); }, s);

  const size = () => { const w = el.clientWidth || 1, h = el.clientHeight || 1; gl.setPixelRatio(dpr); gl.setSize(w, h, false); cam.aspect = w / h; cam.fov = w < h ? 74 : 62; cam.updateProjectionMatrix(); film.size(Math.round(w * dpr), Math.round(h * dpr)); mirror?.getRenderTarget().setSize(Math.round(Math.min(700, w * dpr * 0.5)), Math.round(Math.min(1000, w * dpr * 0.8))); }; const ro = new ResizeObserver(size); ro.observe(el);
  const corner = [at(0.15, 2.82, 0.92), at(0.15, 3.412, 0.92), at(0.15, 3.412, 1.243), at(0.15, 2.82, 1.243)], pv = new THREE.Vector3(); const deskAt = at(0.72, 3.116, 1.082), deskQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2, 0, 'YXZ'));
  const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

  function frame(now: number) {
    if (!alive) return; raf = requestAnimationFrame(frame); const raw = last ? (now - last) / 1000 : 0.016; last = now; const dt = Math.min(raw, 0.05); time += dt; gl.info.reset();
    // lights drift to where they should be; the reflection catches up when they settle
    let moving = false; for (const l of LIGHTS) { const d = goal[l] - room.level[l]; if (Math.abs(d) > 0.002) { room.level[l] += d * (1 - Math.exp(-dt * (l === 'hall' ? 3.5 : 14))); moving = true; } else if (d) { room.level[l] = goal[l]; moving = true; } } if (moving) { room.apply(); dirty = 1; } if (dirty && (!moving || now > reflectAt)) { room.apply(); room.reflect(); reflectAt = now + 350; dirty = moving ? 1 : 0; }
    film.exposure += (expo - film.exposure) * (1 - Math.exp(-dt * 1.9)); if (Math.floor(time * 1.6) % 2 !== blink) { blink ^= 1; if (goal.screen && !focus) draw(); }
    walk.update(dt); const od = doorA; doorA += (doorT - doorA) * (1 - Math.exp(-dt * (doorT ? 2.1 : 5))); if (Math.abs(od - doorA) > 1e-5) { door.rotation.y = doorA * 1.62; door.updateMatrixWorld(true); } room.lift.value.set(1.1, 0.8, 0.52).multiplyScalar(0.035 + doorA * 0.52); under.visible = doorA < 0.02; if (inside && !hinted && !doorT && !focus && !sel && (idle += dt) > 40) { hinted = true; speak('There’s light under the door.'); }
    if (through) { through += dt * (through < 1 ? 2.6 : 1.5); if (through >= 1 && walk.y < -1.41) { loop++; walk.x = 0.43; walk.y = -1.05; walk.vx = walk.vy = 0; walk.face(0.1, -0.03, true); walk.doorOpen = false; walk.target = null; doorT = doorA = 0; door.rotation.y = 0; door.updateMatrixWorld(true); mood(loop, true); goal.hall = room.level.hall = 0; room.apply(); arrange(); room.reflect(); sound.latch(); speak(MOODS[loop % MOODS.length].say); } film.fade = through < 1 ? through : Math.max(0, 2 - through); if (through >= 2) { through = 0; film.fade = 0; } } else if (walk.y < -1.72) { through = 0.001; film.fadeColor.setRGB(1, 0.96, 0.89); }
    if (focus) { focus.t = Math.min(1, focus.t + dt / (calm ? 0.01 : 0.85)); const k = ease(focus.t); walk.place(cam, time); const a = focus.out ? deskAt : focus.from, b = focus.out ? cam.position.clone() : deskAt, qa = focus.out ? deskQ : focus.q, qb = focus.out ? cam.quaternion.clone() : deskQ; const z = Math.max(1, 0.98 / cam.aspect); const dz = deskAt.clone(); dz.x = 0.15 + (0.72 - 0.15) * z; cam.position.lerpVectors(focus.out ? dz : a, focus.out ? b : dz, k); cam.quaternion.slerpQuaternions(qa, qb, k); cam.updateMatrixWorld(); if (focus.t >= 1) { if (focus.out) { focus = null; walk.enabled = true; draw(); } else if (panel.hidden) { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const c of corner) { pv.copy(c).project(cam); const x = (pv.x + 1) / 2 * el.clientWidth, y = (1 - pv.y) / 2 * el.clientHeight; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } Object.assign(panel.style, { left: Math.max(0, x0) + 'px', top: y0 + 'px', width: Math.min(el.clientWidth, x1) - Math.max(0, x0) + 'px', minHeight: y1 - y0 + 'px' }); panel.hidden = false; (panel.querySelector('a') as HTMLElement).focus({ preventScroll: true }); } } } else walk.place(cam, time);
    held?.();
    if (inside && !focus && frames % 3 === 0) { const n = touch ? null : walk.dragging ? null : walk.locked ? pick(-1, -1) : mouse ? pick(mx, my) : pick(-1, -1); if (n !== hot) { hot = n; hover.textContent = n ? n.name : ''; hover.classList.toggle('on', !!n); dot.classList.toggle('on', !!n); cv.style.cursor = n ? 'pointer' : 'grab'; } if (hot && mouse && !walk.locked) { const r = el.getBoundingClientRect(); hover.style.left = mx - r.left + 'px'; hover.style.top = my - r.top + 'px'; } else { hover.style.left = '50%'; hover.style.top = '50%'; } } else if (focus && hot) { hot = null; hover.classList.remove('on'); }
    if (track >= 0) { const dx = 2.1 - walk.x, dy = 2.26 - walk.y, d = Math.hypot(dx, dy); sound.place(Math.min(0.75, 0.62 / (0.5 + d * 0.55)), Math.max(-0.7, Math.min(0.7, (dx * Math.cos(walk.yaw) + dy * Math.sin(walk.yaw)) / Math.max(0.6, d) * 0.7))); }
    film.render(room.scene, cam, calm ? 0 : time); frames++;
    // if the computer can't keep up, draw fewer pixels: judged on a steady stretch, never on the busy start
    if (inside && sharp && !moving && raw < 0.2) { slow += raw * 1000; if (++slowN === 90) { const ms = slow / 90; if (ms < 17.5 && dpr < top && raised < 2) { raised++; dpr = Math.min(top, dpr * 1.2); size(); } else if (ms > 24 && dpr > 0.8) { dpr = Math.max(0.8, dpr * 0.85); if (ms > 40) film.setBloom(false); size(); } last90 = ms; slow = slowN = 0; } }
  }
  // what is different on each loop, beyond the light
  function arrange() { const i = loop % MOODS.length; painting.rotation.x = i === 3 ? Math.PI : 0; painting.updateMatrixWorld(true); suitcase.position.copy(at(1.17 - (i === 2 ? 0.74 : 0), 0.16 + (i === 2 ? 0.62 : 0), 0)); suitcase.rotation.y = i === 2 ? 0.5 : 0; suitcase.updateMatrixWorld(true); solidSuitcase(i === 2); }

  room.load(ac.signal).then(() => {
    if (!alive) return; if (room.look) film.look(room.look); const hinge = at(DOOR_X, -1.422, 0); door.position.copy(hinge); room.scene.add(door); for (const n of ['i_door', 'i_door_things']) if (room.parts[n]) door.attach(room.parts[n]); door.traverse((o) => { o.matrixAutoUpdate = true; }); painting.position.copy(at(3.448, 2.855, 1.8025)); suitcase.position.copy(at(1.17, 0.16, 0));
    for (const [g, n] of [[painting, 'i_painting'], [suitcase, 'i_suitcase']] as const) { room.scene.add(g); if (room.parts[n]) g.attach(room.parts[n]); g.traverse((o) => { o.matrixAutoUpdate = true; }); g.updateMatrixWorld(true); }
    // past the door there is only light
    const beyond = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.6, 2.2), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, 2.7, 1.9), side: THREE.BackSide })); beyond.position.copy(at(0.42, -1.452 - 1.1, 1.05)); room.scene.add(beyond);
    // light under the closed door, so you notice it
    const glowC = document.createElement('canvas'); glowC.width = 64; glowC.height = 64; const gg = glowC.getContext('2d')!, gr = gg.createLinearGradient(0, 64, 0, 0); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,.34)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); gg.fillStyle = gr; gg.fillRect(0, 0, 64, 64); gg.globalCompositeOperation = 'destination-in'; const gs = gg.createLinearGradient(0, 0, 64, 0); gs.addColorStop(0, 'rgba(0,0,0,0)'); gs.addColorStop(0.18, '#000'); gs.addColorStop(0.82, '#000'); gs.addColorStop(1, 'rgba(0,0,0,0)'); gg.fillStyle = gs; gg.fillRect(0, 0, 64, 64);
    const spill = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.6), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(glowC), color: new THREE.Color(0.62, 0.4, 0.22), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); spill.position.copy(at(0.43, -1.1, 0.012)); spill.rotation.x = -Math.PI / 2;
    const gap = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.011), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 3.6, 2.2) })); gap.position.copy(at(0.43, -1.398, 0.008)); gap.rotation.y = Math.PI; under.add(spill, gap); room.scene.add(under);
    if (room.mirror) { const m = room.mirror; m.geometry.computeBoundingBox(); const b = m.geometry.boundingBox!.clone().applyMatrix4(m.matrixWorld); const c = b.getCenter(new THREE.Vector3()), z = b.getSize(new THREE.Vector3()); mirror = new Reflector(new THREE.PlaneGeometry(z.z, z.y), { textureWidth: 512, textureHeight: 800, multisample: small ? 0 : 4, color: 0x6c6c6c }); mirror.getRenderTarget().texture.type = THREE.HalfFloatType; mirror.position.copy(c); mirror.position.x -= 0.001; mirror.rotation.y = -Math.PI / 2; room.scene.add(mirror); const again = mirror.onBeforeRender; mirror.onBeforeRender = function (this: THREE.Object3D, ...a: Parameters<typeof again>) { if (frames % 2 === 0) again.apply(this, a); }; m.visible = false; room.mirror = mirror as unknown as THREE.Mesh; }
    size(); mood(0, true); room.apply(); room.reflect(); dirty = 0; gl.compile(room.scene, cam); opt.ready?.(); raf = requestAnimationFrame(frame); room.sharpen(ac.signal).then(() => { sharp = true; dirty = 1; }, () => {});
  }).catch((e) => { if (!ac.signal.aborted) { console.error('room', e); opt.fail?.('The room didn’t load.'); } });
  const vis = () => { cancelAnimationFrame(raf); last = 0; if (document.hidden) void sound.ctx?.suspend(); else { if (inside) void sound.ctx?.resume(); if (alive && frames) raf = requestAnimationFrame(frame); } }; document.addEventListener('visibilitychange', vis, s);

  const stop = (() => { alive = false; cancelAnimationFrame(raf); ac.abort(); ro.disconnect(); clearTimeout(sayT); walk.dispose(); sound.close(); film.dispose(); mirror?.dispose(); room.dispose(); gl.dispose(); cv.remove(); ui.remove(); }) as (() => void) & { enter?: () => void; api?: unknown };
  stop.enter = () => { inside = true; walk.enabled = true; ui.classList.add('in'); sound.start(); lock(); speak(touch ? 'Drag to look. Tap the floor to walk, tap things to use them.' : 'W A S D to walk, mouse to look, click things. Esc frees the mouse.', 7500); };
  stop.api = { walk, room, film, sound, gl, use: (id: string) => use(THINGS.find((t) => t.id === id)!), goal, mood: (i: number) => { loop = i; mood(i, true); arrange(); }, hot: () => hot?.id, state: () => ({ sharp, loop, doorA, focus: !!focus, dpr, ms: Math.round(last90 * 10) / 10, calls: gl.info.render.calls, tris: gl.info.render.triangles }), lookAt: (x: number, y: number, yaw: number, pitch: number) => { walk.x = x; walk.y = y; walk.face(yaw, pitch, true); } };
  // Put the camera exactly where one of the photos was taken (degrees), to compare with it. Used for checks and the poster.
  (stop.api as Record<string, unknown>).hold = (p: number[] | null, fov = 60) => { held = p && (() => { const [y, q, r] = [p[3], p[4], p[5]].map(THREE.MathUtils.degToRad); cam.position.copy(at(p[0], p[1], p[2])); cam.rotation.set(q, -y, -r, 'YXZ'); cam.fov = fov; cam.updateProjectionMatrix(); }); if (!p) size(); };
  return stop;
}
const DOOR_X = 0.045;
const solidSuitcase = (moved: boolean) => { const s = SOLID[SUITCASE]; [s[0], s[1], s[2], s[3]] = moved ? [0.2, 0.64, 0.6, 0.98] : [0.98, 1.37, 0, 0.28]; };
