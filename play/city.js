// City piece: a year of GitHub contributions. It starts as the flat grid
// (one square per day). Click it and the camera tilts down into a city: each
// busy day grows into a building, height by count, neighbours join up, empty
// days turn into parks with footpaths, and low-poly cars, ships and people
// move through it. Drag to look around, scroll to zoom, click to flatten it.
// Hover any day for its count.
//   <div class="play" data-play="city"><script type="application/json">
//     { "start": "2025-12-14", "c": [0, 3, 12, ...] }   one count per day
//   </script></div>
// A .city-hint in the same figure gets the right hint for the mode.

const CSS_ID = 'play-city-css';
const CSS = `
.pcity { position: relative; touch-action: pan-y; cursor: pointer; user-select: none; -webkit-user-select: none; outline: none; }
.pcity:focus-visible { box-shadow: 0 0 0 2px var(--rule); border-radius: 8px; }
.pcity.d3 { cursor: grab; }
.pcity.drag { cursor: grabbing; }
.pcity canvas { display: block; width: 100%; height: 100%; }
.pcity.d3 canvas { -webkit-mask-image: linear-gradient(90deg, transparent, #000 4%, #000 96%, transparent), linear-gradient(transparent, #000 8%, #000 92%, transparent); -webkit-mask-composite: source-in; mask-image: linear-gradient(90deg, transparent, #000 4%, #000 96%, transparent), linear-gradient(transparent, #000 8%, #000 92%, transparent); mask-composite: intersect; }
.pcity-tip { position: absolute; left: 0; top: 0; padding: 6px 10px; border-radius: 8px; background: var(--bg); color: var(--t2); box-shadow: 0 0 0 1px var(--rule), 0 8px 20px -8px rgba(0, 0, 0, 0.5); white-space: nowrap; pointer-events: none; opacity: 0; transition: opacity 120ms ease; z-index: 1; }
.pcity-tip b { font-weight: inherit; color: #39d353; }
.pcity-tip.on { opacity: 1; }
`;

const GREENS = [[14, 68, 41], [0, 109, 50], [38, 166, 65], [57, 211, 83]];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const VIEW = { yaw: -0.2, pitch: 0.62 };          // where the 3D camera settles
const YAW = [-0.4, 0.4], PITCH = [0.38, 0.95];    // how far a drag can take it
const TOP = Math.PI / 2;                          // straight down: the flat grid
const ROADS = [8.05, 8.65, -1.05, -1.65];         // lane centres (z): two in front, two behind
const LABEL = 22;                                 // room under the scene for the months
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

export function mount(el) {
  if (!document.getElementById(CSS_ID)) {
    const s = document.createElement('style');
    s.id = CSS_ID;
    s.textContent = CSS;
    document.head.appendChild(s);
  }
  const raw = el.querySelector('script[type="application/json"]');
  if (!raw) return;
  const data = JSON.parse(raw.textContent);
  el.querySelectorAll('.piece-note').forEach((n) => n.remove());
  const fig = el.closest('figure');
  const hint = fig && fig.querySelector('.city-hint');

  const wrap = document.createElement('div');
  wrap.className = 'pcity';
  wrap.tabIndex = 0;
  wrap.setAttribute('role', 'button');
  wrap.setAttribute('aria-label', 'Show the contributions as a 3D city');
  const cv = document.createElement('canvas');
  const tip = document.createElement('div');
  tip.className = 'pcity-tip';
  wrap.append(cv, tip);
  el.appendChild(wrap);
  const ctx = cv.getContext('2d');

  // Days to towers. Week columns along x, weekdays along z (Sunday at the back).
  const t0 = new Date(data.start + 'T12:00:00');
  const busy = data.c.filter(Boolean).sort((a, b) => a - b);
  const top = busy.length ? busy[Math.floor(busy.length * 0.97)] : 1;
  const firstDow = t0.getDay();
  const towers = data.c.map((c, i) => {
    const date = new Date(t0.getTime() + i * 864e5);
    const slot = i + firstDow;
    const t = Math.min(1, c / top);
    let seed = ((i + 1) * 2654435761) % 4294967296;
    const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
    return {
      kind: 'tower', c, date, t,
      x: Math.floor(slot / 7) + 0.5, z: (slot % 7) + 0.5,
      h: c ? 0.25 + 4.2 * Math.sqrt(t) : 0,
      col: c ? GREENS[Math.min(3, Math.floor(t * 4))] : null,
      lit: Array.from({ length: 64 }, rnd),
      hue: rnd() < 0.18,
      tree: rnd() < 0.5, tx: rnd() * 0.4 - 0.2, tz: rnd() * 0.4 - 0.2,
      walker: rnd() < 0.22, wp: rnd() * 6, ws: 0.4 + rnd() * 0.5
    };
  });
  const weeks = Math.floor((towers.length - 1 + firstDow) / 7) + 1;
  const cx = weeks / 2, cz = 3.5;
  const months = [];
  towers.forEach((tw) => {
    if (tw.date.getDate() === 1) months.push({ x: tw.x - 0.5, label: MONTHS[tw.date.getMonth()] + (tw.date.getMonth() === 0 ? ' ' + tw.date.getFullYear() : '') });
  });
  // The city plan. Same data every visit: a seeded random walks the grid once.
  //   Busy days become buildings of a few kinds (block, stepped, twin, spire).
  //   Four busy neighbours in a square can fuse into one big building.
  //   Busy neighbours join with a low podium, or a skybridge when both are tall.
  //   Empty days become parks; neighbouring parks share a footpath.
  //   Every few weeks a street cuts the grid and cars use it.
  let seedG = 20261219;
  const R = () => ((seedG = (seedG * 1664525 + 1013904223) % 4294967296) / 4294967296);
  const grid = new Map();
  for (const tw of towers) { tw.gx = Math.floor(tw.x); tw.gz = Math.floor(tw.z); tw.nb = []; grid.set(tw.gx + '|' + tw.gz, tw); }
  const cell = (gx, gz) => grid.get(gx + '|' + gz);
  const avenues = [];
  for (let g = 3 + Math.floor(R() * 3); g < weeks - 1; g += 5 + Math.floor(R() * 4)) avenues.push(g);
  const isAve = (g) => avenues.includes(g);
  for (const tw of towers) if (tw.c) {
    const r = R();
    tw.type = tw.t >= 0.85 ? 'spire' : r < 0.3 && tw.h > 1.2 ? 'stepped' : r < 0.55 && tw.h > 0.7 ? 'twin' : 'block';
  }
  const megas = [];
  for (let gx = 0; gx < weeks - 1; gx++) for (let gz = 0; gz < 6; gz++) {
    if (isAve(gx + 1)) continue;
    const four = [cell(gx, gz), cell(gx + 1, gz), cell(gx, gz + 1), cell(gx + 1, gz + 1)];
    if (four.some((q) => !q || !q.c || q.mega || q.t < 0.4) || R() > 0.75) continue;
    const top4 = four.reduce((a, b) => (b.t > a.t ? b : a));
    const m = { kind: 'mega', x: gx + 1, z: gz + 1, cells: four, h: top4.h * 1.1, col: top4.col };
    four.forEach((q) => { q.mega = m; });
    megas.push(m);
  }
  const links = [], lawns = [], paths = [];
  for (const tw of towers) for (const [dx, dz] of [[1, 0], [0, 1]]) {
    const n = cell(tw.gx + dx, tw.gz + dz);
    if (!n) continue;
    if (!tw.c && !n.c) { if (!(dx && isAve(tw.gx + 1))) lawns.push({ a: tw, b: n }); continue; }
    if (!tw.c || !n.c || (dx && isAve(tw.gx + 1)) || (tw.mega && tw.mega === n.mega)) continue;
    const lo = Math.min(tw.mega ? tw.mega.h : tw.h, n.mega ? n.mega.h : n.h);
    const r = R();
    if (lo > 1.5 && r < 0.5) links.push({ kind: 'bridge', a: tw, b: n, dx, dz, y: lo * (0.4 + R() * 0.35), x: tw.x + dx * 0.5, z: tw.z + dz * 0.5 });
    else if (r < 0.75) links.push({ kind: 'podium', a: tw, b: n, dx, dz, y: Math.min(lo, 0.25 + R() * 0.3), x: tw.x + dx * 0.5, z: tw.z + dz * 0.5 });
  }
  // Where four parks meet, fill the little square between them too.
  const corners = [];
  for (let gx = 0; gx < weeks - 1; gx++) for (let gz = 0; gz < 6; gz++) {
    const q = [cell(gx, gz), cell(gx + 1, gz), cell(gx, gz + 1), cell(gx + 1, gz + 1)];
    if (!isAve(gx + 1) && q.every((t) => t && !t.c)) corners.push([gx + 1, gz + 1]);
  }
  // Footpaths: a tree through each park, so no loops or grids of paths.
  const root = new Map();
  const find = (t) => { while (root.get(t) !== t) t = root.get(t); return t; };
  towers.forEach((t) => root.set(t, t));
  for (const l of lawns.map((l) => [R(), l]).sort((a, b) => a[0] - b[0]).map((x) => x[1])) {
    const ra = find(l.a), rb = find(l.b);
    if (ra === rb || R() < 0.35) continue;
    root.set(ra, rb);
    paths.push(l); l.a.nb.push(l.b); l.b.nb.push(l.a);
  }
  const parks = towers.filter((tw) => !tw.c).map((tw) => ({ kind: 'park', it: tw, x: tw.x, z: tw.z }));
  const cars = Array.from({ length: 12 }, (_, i) => {
    const lane = i % 4;
    return { kind: 'car', z: ROADS[lane], dir: lane % 2 ? -1 : 1, x: Math.random() * (weeks + 6) - 3, v: 2.5 + Math.random() * 2.5, m: i % 6, sc: 1 };
  });
  for (const g of avenues) {
    const dir = R() < 0.5 ? 1 : -1;
    cars.push({ kind: 'car', ax: true, x: g, z: Math.random() * 9 - 1, dir, v: 1.4 + Math.random(), m: Math.floor(R() * 6), sc: 0.6 });
  }
  const ships = Array.from({ length: 3 }, (_, i) => ({ x: Math.random() * (weeks + 20) - 10, y: 5.4 + Math.random() * 1.2, z: -2 + Math.random() * 11, dir: i % 2 ? -1 : 1, v: 5 + Math.random() * 6, bob: 1 + Math.random(), p: Math.random() * 6, glow: ['0,220,255', '255,60,180', '120,255,160'][i % 3] }));
  const stars = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random(), a: 0.2 + Math.random() * 0.5, f: 0.5 + Math.random() * 2, p: Math.random() * 6 }));

  // Camera. u runs 0 (flat) to 1 (city); yaw/pitch ease toward the drag target.
  const cam = { zoom: 1, px: 0, py: 0, u: 0, to: 0, ty: VIEW.yaw, tp: VIEW.pitch, dy: VIEW.yaw, dp: VIEW.pitch, yaw: 0, pitch: TOP, scale: 10, ox: 0, oy: 0 };
  let W = 0, H = 0, dpr = 1, hover = null, hits = [], last = 0, raf = 0, seen = true;

  const ease = (u) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
  const growOf = (e) => Math.max(0, Math.min(1, (e - 0.25) / 0.75));
  const lerp = (a, b, u) => a + (b - a) * u;
  const mix = (a, b, u) => [lerp(a[0], b[0], u), lerp(a[1], b[1], u)];
  const rgb = (c, k) => `rgb(${c.map((v) => Math.min(255, Math.round(v * k))).join(',')})`;

  function proj(x, y, z, yaw = cam.yaw, pitch = cam.pitch, scale = cam.scale, ox = cam.ox, oy = cam.oy) {
    const X = x - cx, Z = z - cz;
    const rx = Math.cos(yaw) * X - Math.sin(yaw) * Z;
    const rz = Math.sin(yaw) * X + Math.cos(yaw) * Z;
    return [ox + rx * scale, oy + (rz * Math.sin(pitch) - y * Math.cos(pitch)) * scale, rz];
  }
  // What the scene covers at an angle, at scale 1: ground, roads, tallest tower.
  function bounds(yaw, pitch, grow, roads) {
    const z0 = roads ? -2 : -0.1, z1 = roads ? 9 : 7.1;
    let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity;
    for (const [x, z] of [[-0.1, z0], [weeks + 0.1, z0], [-0.1, z1], [weeks + 0.1, z1]]) {
      for (const y of [0, roads ? Math.max(5.4 * grow, 6.4) : 4.45 * grow]) {
        const p = proj(x, y, z, yaw, pitch, 1, 0, 0);
        a = Math.min(a, p[0]); b = Math.max(b, p[0]); c = Math.min(c, p[1]); d = Math.max(d, p[1]);
      }
    }
    return { a, b, c, d };
  }
  // Flat: full width, as tall as that needs. City: a fixed frame scaled for the
  // settled view, so dragging turns it without zooming.
  function frames() {
    const f = bounds(0, TOP, 0, false);
    const s2 = W / (f.b - f.a);
    const h2 = Math.round((f.d - f.c) * s2 + LABEL + 4);
    const h3 = W < 640 ? 240 : 320;
    const g = bounds(VIEW.yaw, VIEW.pitch, 1, true);
    const s3 = Math.min((W - 24) / (g.b - g.a), (h3 - LABEL - 20) / (g.d - g.c));
    return { s2, h2, s3, h3 };
  }

  function step(now) {
    raf = 0;
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0);
    last = now;
    let moving = false;
    if (cam.u !== cam.to) {
      const d = reduce ? 1 : dt / 1.1;
      cam.u = cam.to > cam.u ? Math.min(cam.to, cam.u + d) : Math.max(cam.to, cam.u - d);
      moving = true;
    }
    const e = ease(cam.u);
    const k = 1 - Math.pow(0.002, dt);
    const ty = cam.to ? cam.ty : VIEW.yaw, tp = cam.to ? cam.tp : VIEW.pitch;
    cam.dy += (ty - cam.dy) * k;
    cam.dp += (tp - cam.dp) * k;
    if (Math.abs(ty - cam.dy) > 1e-4 || Math.abs(tp - cam.dp) > 1e-4) moving = true;
    cam.yaw = lerp(0, cam.dy, e);
    cam.pitch = lerp(TOP, cam.dp, e);

    const w = wrap.getBoundingClientRect().width;
    if (w !== W) { W = w; H = 0; }
    const fr = frames();
    const h = Math.round(lerp(fr.h2, fr.h3, e));
    if (h !== H) { wrap.style.height = h + 'px'; size(h); }
    const z = 1 + (cam.zoom - 1) * e;
    cam.scale = lerp(fr.s2, fr.s3, e) * z;
    const grow = growOf(e);
    const b = bounds(cam.yaw, cam.pitch, grow, e > 0.02);
    cam.ox = W / 2 - ((b.a + b.b) / 2) * cam.scale + cam.px * e;
    cam.oy = (H - LABEL) / 2 - ((b.c + b.d) / 2) * cam.scale + cam.py * e;

    const drive = e > 0.6 && !reduce;
    if (drive) for (const c of cars) {
      if (c.ax) { c.z += c.dir * c.v * dt; if (c.z > 9) c.z = -1.5; if (c.z < -1.5) c.z = 9; continue; }
      c.x += c.dir * c.v * dt;
      if (c.x > weeks + 3) c.x = -3;
      if (c.x < -3) c.x = weeks + 3;
    }
    if (drive) for (const sh of ships) {
      sh.x += sh.dir * sh.v * dt;
      if (sh.x > weeks + 12) { sh.x = -12; sh.z = -2 + Math.random() * 11; }
      if (sh.x < -12) { sh.x = weeks + 12; sh.z = -2 + Math.random() * 11; }
    }
    draw(e, grow);
    if (seen && (moving || drive)) raf = requestAnimationFrame(step);
  }
  const kick = () => { if (!raf && seen) { last = 0; raf = requestAnimationFrame(step); } };
  const redraw = () => { if (!raf) draw(ease(cam.u), growOf(ease(cam.u))); };

  function quad(p, fill) {
    ctx.beginPath();
    ctx.moveTo(p[0][0], p[0][1]);
    for (let i = 1; i < p.length; i++) ctx.lineTo(p[i][0], p[i][1]);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  }
  // Windows on a wall: rows up the height, columns across; some lit warm,
  // the rest dark glass. p runs bottom-left, bottom-right, top-right, top-left.
  function windows(p, lit, h, cols, off) {
    if (Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]) < 7 || Math.hypot(p[3][0] - p[0][0], p[3][1] - p[0][1]) < 6) return;
    const rows = Math.max(1, Math.floor(h / 0.24));
    const at = (u, v) => mix(mix(p[3], p[2], u), mix(p[0], p[1], u), v);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const u0 = (c + 0.22) / cols, u1 = (c + 0.78) / cols;
      const v0 = (r + 0.3) / rows, v1 = (r + 0.7) / rows;
      const on = lit[(r * cols + c + off) % 64] < 0.45;
      quad([at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)], on ? 'rgba(255,236,170,0.85)' : 'rgba(0,0,0,0.22)');
    }
  }
  // A box from y0 up h: the walls that face us, then the roof. Returns its
  // polygons; a ghost box only measures them (for hover on fused buildings).
  function box(x, z, sx, sz, h, col, light = 1, y0 = 0, ghost = false, lit = null) {
    const B = [proj(x - sx, y0, z - sz), proj(x + sx, y0, z - sz), proj(x + sx, y0, z + sz), proj(x - sx, y0, z + sz)];
    const y1 = y0 + h;
    const T = [proj(x - sx, y1, z - sz), proj(x + sx, y1, z - sz), proj(x + sx, y1, z + sz), proj(x - sx, y1, z + sz)];
    const polys = [];
    if (h * Math.cos(cam.pitch) * cam.scale > 0.6) {
      for (const [a, b, n] of [[0, 1, -TOP], [1, 2, 0], [2, 3, TOP], [3, 0, Math.PI]]) {
        const nz = Math.sin(cam.yaw) * Math.cos(n) + Math.cos(cam.yaw) * Math.sin(n);
        if (nz <= 0) continue;
        const nx = Math.cos(cam.yaw) * Math.cos(n) - Math.sin(cam.yaw) * Math.sin(n);
        const p = [B[a], B[b], T[b], T[a]];
        if (!ghost) {
          quad(p, rgb(col, (0.6 - nx * 0.2) * light));
          if (lit) windows(p, lit, h, Math.max(1, Math.round((a % 2 ? sz : sx) * 2 / 0.2)), a * 17 + Math.round(y0 * 10));
        }
        polys.push(p);
      }
    }
    if (!ghost) quad(T, rgb(col, 1.2 * light));
    polys.push(T);
    return polys;
  }

  // Low-poly meshes. A model is a list of convex parts, each with its own
  // colour; faces facing away are skipped, the rest lit by one sun.
  function shape(bot, top, col, o = {}) {
    const v = bot.concat(top);
    const f = [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]];
    return { v, f, col, ...o };
  }
  const rect = (x0, x1, y, z0, z1) => [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]];
  const cube = (x0, x1, y0, y1, z0, z1, col, o) => shape(rect(x0, x1, y0, z0, z1), rect(x0, x1, y1, z0, z1), col, o);
  const frus = (b, t, y0, y1, col, o) => shape(rect(b[0], b[1], y0, b[2], b[3]), rect(t[0], t[1], y1, t[2], t[3]), col, o);
  function cone(r, y0, y1, col, n = 5, cx = 0, cz = 0) {
    const v = [];
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + 0.3; v.push([cx + Math.cos(a) * r, y0, cz + Math.sin(a) * r]); }
    v.push([cx, y1, cz]);
    const f = [v.slice(0, n).map((_, i) => i)];
    for (let i = 0; i < n; i++) f.push([i, (i + 1) % n, n]);
    return { v, f, col };
  }
  const tri = (a, b, c, col) => ({ v: [a, b, c], f: [[0, 1, 2]], col, two: true });

  const TIRE = [26, 26, 32], GLASS = [70, 95, 130];
  const PAINT = [[214, 64, 64], [236, 236, 230], [64, 112, 214], [242, 196, 48], [44, 46, 56], [86, 196, 168]];
  const CAR = PAINT.map((p) => [
    cube(-0.17, -0.07, 0, 0.09, 0.11, 0.15, TIRE), cube(0.1, 0.2, 0, 0.09, 0.11, 0.15, TIRE),
    cube(-0.17, -0.07, 0, 0.09, -0.15, -0.11, TIRE), cube(0.1, 0.2, 0, 0.09, -0.15, -0.11, TIRE),
    cube(-0.3, 0.3, 0.05, 0.15, -0.13, 0.13, p),
    frus([-0.18, 0.14, -0.12, 0.12], [-0.13, 0.05, -0.1, 0.1], 0.15, 0.25, GLASS),
    cube(0.3, 0.31, 0.08, 0.12, 0.06, 0.11, [255, 240, 200], { glow: true }), cube(0.3, 0.31, 0.08, 0.12, -0.11, -0.06, [255, 240, 200], { glow: true }),
    cube(-0.31, -0.3, 0.08, 0.12, 0.06, 0.11, [255, 50, 60], { glow: true }), cube(-0.31, -0.3, 0.08, 0.12, -0.11, -0.06, [255, 50, 60], { glow: true })
  ]);
  const HULL = [205, 214, 230], WING = [120, 136, 165];
  const SHIP = [
    tri([0.05, 0, 0.08], [-0.32, -0.01, 0.5], [-0.3, 0, 0.08], WING),
    tri([0.05, 0, -0.08], [-0.32, -0.01, -0.5], [-0.3, 0, -0.08], WING),
    { v: [[0.55, 0, 0], [-0.35, 0.1, 0], [-0.35, -0.05, 0], [-0.35, 0.02, -0.13], [-0.35, 0.02, 0.13]], f: [[0, 1, 3], [0, 3, 2], [0, 2, 4], [0, 4, 1], [1, 4, 2, 3]], col: HULL },
    { v: [[0.2, 0.05, 0], [-0.05, 0.1, 0], [-0.02, 0.06, -0.05], [-0.02, 0.06, 0.05]], f: [[0, 1, 2], [0, 3, 1], [0, 2, 3], [1, 3, 2]], col: GLASS },
    tri([-0.12, 0.08, 0], [-0.37, 0.28, 0], [-0.35, 0.08, 0], WING)
  ];
  const BARK = [112, 78, 48];
  const PINE = [cube(-0.03, 0.03, 0, 0.12, -0.03, 0.03, BARK), cone(0.17, 0.1, 0.34, [40, 128, 74]), cone(0.12, 0.25, 0.5, [56, 158, 92])];
  const ROUND = [cube(-0.03, 0.03, 0, 0.14, -0.03, 0.03, BARK), cone(0.18, 0.3, 0.12, [52, 146, 80], 6), cone(0.18, 0.3, 0.5, [70, 170, 96], 6)];
  const SHIRTS = [[224, 90, 120], [90, 150, 230], [240, 200, 80], [150, 110, 220], [80, 190, 140]];
  const PERSON = SHIRTS.map((s) => [
    cube(-0.025, 0.025, 0, 0.09, -0.035, 0.035, [52, 58, 84]),
    cube(-0.03, 0.03, 0.09, 0.19, -0.045, 0.045, s),
    cube(-0.025, 0.025, 0.19, 0.24, -0.025, 0.025, [240, 202, 170])
  ]);
  const FUR = [206, 156, 104];
  const DOG = [
    cube(-0.005, 0.005, 0, 0.035, -0.02, 0.02, FUR), cube(-0.055, -0.045, 0, 0.035, -0.02, 0.02, FUR),
    cube(-0.06, 0.03, 0.03, 0.07, -0.022, 0.022, FUR),
    cube(0.03, 0.07, 0.05, 0.09, -0.02, 0.02, FUR),
    tri([-0.06, 0.06, 0], [-0.09, 0.1, 0], [-0.06, 0.07, 0], FUR)
  ];
  const SUN = (() => { const l = [-0.45, 0.8, 0.4], n = Math.hypot(...l); return l.map((v) => v / n); })();
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const avg = (ps) => { const c = [0, 0, 0]; for (const p of ps) { c[0] += p[0]; c[1] += p[1]; c[2] += p[2]; } return c.map((v) => v / ps.length); };
  function mesh(parts, ox, oy, oz, heading, sc, light = 1) {
    const ch = Math.cos(heading), sh = Math.sin(heading);
    const view = [Math.sin(cam.yaw) * Math.cos(cam.pitch), Math.sin(cam.pitch), Math.cos(cam.yaw) * Math.cos(cam.pitch)];
    const list = parts.map((p) => {
      const w = p.v.map(([x, y, z]) => [ox + (x * ch - z * sh) * sc, oy + y * sc, oz + (x * sh + z * ch) * sc]);
      const c = avg(w);
      return { p, w, c, d: dot(c, view) };
    }).sort((a, b) => a.d - b.d);
    ctx.lineWidth = 0.5;
    ctx.lineJoin = 'round';
    for (const { p, w, c } of list) {
      for (const f of p.f) {
        const fv = f.map((i) => w[i]);
        const e1 = sub(fv[1], fv[0]), e2 = sub(fv[2], fv[0]);
        let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
        const len = Math.hypot(...n) || 1;
        n = n.map((v) => v / len);
        if (!p.two && dot(n, sub(avg(fv), c)) < 0) n = n.map((v) => -v);
        let facing = dot(n, view);
        if (p.two && facing < 0) { n = n.map((v) => -v); facing = -facing; }
        if (facing <= 0) continue;
        const k = p.glow ? 1 : (0.55 + 0.55 * Math.max(0, dot(n, SUN))) * light;
        const fill = rgb(p.col, k);
        ctx.beginPath();
        fv.forEach((q, i) => { const s = proj(q[0], q[1], q[2]); if (i) ctx.lineTo(s[0], s[1]); else ctx.moveTo(s[0], s[1]); });
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.strokeStyle = fill;
        ctx.fill();
        ctx.stroke();
      }
    }
  }

  function draw(e, grow) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    hits = [];
    const st = getComputedStyle(el);
    const light = document.documentElement.getAttribute('data-theme') === 'light';
    const ink = light ? '0,0,0' : '255,255,255';
    const night = e > 0.02;
    const now = performance.now() / 1000;
    const s = 0.4;

    if (night) {
      // Stars on the page's own background, no box, so nothing marks an edge.
      for (const st2 of stars) {
        ctx.fillStyle = `rgba(${light ? '40,60,120' : '255,255,255'},${e * st2.a * (0.6 + 0.4 * Math.sin(now * st2.f + st2.p))})`;
        ctx.fillRect(st2.x * W, st2.y * H * 0.55, 1, 1);
      }
      // One quiet plate under the city, plain roads, the cross streets.
      const plate = `rgba(${ink},${0.035 * e})`;
      quad([proj(-0.15, 0, -0.15), proj(weeks + 0.15, 0, -0.15), proj(weeks + 0.15, 0, 7.15), proj(-0.15, 0, 7.15)], plate);
      const asphalt = light ? `rgba(60,64,74,${0.9 * e})` : `rgba(30,33,42,${e})`;
      for (const [z0, z1] of [[7.75, 8.95], [-1.95, -0.75]]) {
        quad([proj(-1, 0, z0), proj(weeks + 1, 0, z0), proj(weeks + 1, 0, z1), proj(-1, 0, z1)], asphalt);
        const a = proj(-1, 0, (z0 + z1) / 2), b = proj(weeks + 1, 0, (z0 + z1) / 2);
        ctx.setLineDash([5, 9]);
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]);
        ctx.strokeStyle = `rgba(255,255,255,${0.22 * e})`;
        ctx.stroke();
        ctx.setLineDash([]);
      }
      for (const g of avenues) {
        quad([proj(g - 0.1, 0, -0.75), proj(g + 0.1, 0, -0.75), proj(g + 0.1, 0, 7.75), proj(g - 0.1, 0, 7.75)], asphalt);
      }
      // Parks, in the flat grid's empty-day grey so green always means commits.
      // Neighbouring parks join, so they read as one lawn.
      const grass = (hot) => `rgba(${ink},${hot ? 0.3 : 1 - 0.93 / (1 - 0.035 * e)})`; // with the plate under it, the flat grid's 0.07
      for (const tw of towers) {
        if (tw.c) continue;
        const T = [proj(tw.x - s, 0, tw.z - s), proj(tw.x + s, 0, tw.z - s), proj(tw.x + s, 0, tw.z + s), proj(tw.x - s, 0, tw.z + s)];
        quad(T, grass(hover === tw));
        hits.push({ it: tw, polys: [T] });
      }
      if (grow > 0.05) {
        for (const { a, b } of lawns) {
          const g = Math.min(1, grow * 3);
          const x0 = a.x === b.x ? a.x - s : Math.min(a.x, b.x) + s, x1 = a.x === b.x ? a.x + s : Math.max(a.x, b.x) - s;
          const z0 = a.z === b.z ? a.z - s : Math.min(a.z, b.z) + s, z1 = a.z === b.z ? a.z + s : Math.max(a.z, b.z) - s;
          ctx.globalAlpha = g;
          quad([proj(x0, 0, z0), proj(x1, 0, z0), proj(x1, 0, z1), proj(x0, 0, z1)], grass(false));
          ctx.globalAlpha = 1;
        }
        ctx.globalAlpha = Math.min(1, grow * 3);
        for (const [x, z] of corners) quad([proj(x - 0.1, 0, z - 0.1), proj(x + 0.1, 0, z - 0.1), proj(x + 0.1, 0, z + 0.1), proj(x - 0.1, 0, z + 0.1)], grass(false));
        ctx.globalAlpha = 1;
        const stone = `rgba(214,204,176,${0.55 * e})`, w = 0.03;
        for (const { a, b } of paths) {
          const x0 = Math.min(a.x, b.x) - w, x1 = Math.max(a.x, b.x) + w, z0 = Math.min(a.z, b.z) - w, z1 = Math.max(a.z, b.z) + w;
          quad([proj(x0, 0, z0), proj(x1, 0, z0), proj(x1, 0, z1), proj(x0, 0, z1)], stone);
        }
      }
    }

    // Months along the front.
    ctx.font = `12px ${st.fontFamily}`;
    ctx.fillStyle = night ? `rgba(${ink},${0.3 + 0.25 * e})` : (st.getPropertyValue('--t3').trim() || `rgba(${ink},.48)`);
    ctx.textAlign = 'left';
    const lz = lerp(7.1, 9.3, e);
    let lastEnd = -Infinity;
    for (const m of months) {
      const p = proj(m.x, 0, lz);
      const w = ctx.measureText(m.label).width;
      if (p[0] < lastEnd + 10 || p[0] + w > W) continue;
      ctx.fillText(m.label, p[0], p[1] + 15);
      lastEnd = p[0] + w;
    }

    if (!night) {
      // The flat grid: one square per day.
      for (const tw of towers) {
        const hot = hover === tw;
        if (!tw.c) {
          const T = [proj(tw.x - s, 0, tw.z - s), proj(tw.x + s, 0, tw.z - s), proj(tw.x + s, 0, tw.z + s), proj(tw.x - s, 0, tw.z + s)];
          quad(T, `rgba(${ink},${hot ? 0.3 : 0.07})`);
          hits.push({ it: tw, polys: [T] });
        } else hits.push({ it: tw, polys: box(tw.x, tw.z, s, s, 0.02, tw.col, hot ? 1.6 : 1) });
      }
      return;
    }

    // The city, back to front.
    const fuse = grow > 0.05;
    const items = towers.filter((tw) => tw.c).concat(fuse ? megas.concat(links, parks) : [], cars);
    const order = items.map((it) => ({ it, d: proj(it.x, 0, it.z)[2] })).sort((a, b) => a.d - b.d);
    for (const { it } of order) {
      if (it.kind === 'car') drawCar(it, e);
      else if (it.kind === 'park') drawPark(it.it, grow, now);
      else if (it.kind === 'mega') drawMega(it, grow);
      else if (it.kind === 'bridge' || it.kind === 'podium') drawLink(it, grow);
      else if (fuse && it.mega) hits.push({ it, polys: box(it.x, it.z, 0.5, 0.5, it.mega.h * grow, null, 1, 0, true) });
      else hits.push({ it, polys: drawBuilding(it, grow) });
    }

    // Ships above the skyline.
    for (const sh of ships) drawShip(sh, e);
  }

  // A busy day: a green building, its kind picked once in the plan.
  function drawBuilding(it, grow) {
    const L = hover === it ? 1.6 : 1, col = it.col, s = 0.4, h = Math.max(0.02, it.h * grow);
    const w = grow > 0.3 ? it.lit : null;
    if (grow < 0.05 || it.type === 'block') return box(it.x, it.z, s, s, h, col, L, 0, false, w);
    if (it.type === 'stepped') {
      return box(it.x, it.z, s, s, h * 0.55, col, L, 0, false, w)
        .concat(box(it.x, it.z, s * 0.72, s * 0.72, h * 0.27, col, L, h * 0.55, false, w))
        .concat(box(it.x, it.z, s * 0.45, s * 0.45, h * 0.18, col, L, h * 0.82, false, w));
    }
    if (it.type === 'twin') {
      const two = [[it.x - 0.2, 0.18, h], [it.x + 0.2, 0.18, h * 0.72]];
      if (proj(two[0][0], 0, it.z)[2] > proj(two[1][0], 0, it.z)[2]) two.reverse();
      return two.flatMap(([x, sx, hh]) => box(x, it.z, sx, s, hh, col, L, 0, false, w));
    }
    const polys = box(it.x, it.z, s, s, h * 0.78, col, L, 0, false, w).concat(box(it.x, it.z, s * 0.55, s * 0.55, h * 0.22, col, L, h * 0.78, false, w));
    mesh([cone(0.14, 0, 0.7, col, 4)], it.x, h, it.z, 0.785, grow, L * 1.15);
    return polys;
  }
  // Four busy days fused into one stepped tower with a spire.
  function drawMega(m, grow) {
    const L = m.cells.includes(hover) ? 1.6 : 1, h = m.h * grow;
    const w = grow > 0.3 ? m.cells[0].lit : null;
    box(m.x, m.z, 0.92, 0.92, h * 0.3, m.col, L, 0, false, w);
    box(m.x, m.z, 0.68, 0.68, h * 0.5, m.col, L, h * 0.3, false, w);
    box(m.x, m.z, 0.42, 0.42, h * 0.2, m.col, L, h * 0.8, false, w);
    mesh([cone(0.12, 0, 0.8, m.col, 4)], m.x, h, m.z, 0.785, grow, L * 1.15);
  }
  // Two busy neighbours joined: a low podium across the gap, or a skybridge.
  function drawLink(l, grow) {
    const L = hover === l.a || hover === l.b ? 1.6 : 1;
    const col = l.a.t < l.b.t ? l.a.col : l.b.col;
    if (l.kind === 'podium') box(l.x, l.z, l.dx ? 0.12 : 0.3, l.dz ? 0.12 : 0.3, l.y * grow, col, L * 0.9);
    else box(l.x, l.z, l.dx ? 0.12 : 0.07, l.dz ? 0.12 : 0.07, 0.1 * grow, col, L * 1.1, l.y * grow);
  }
  // An empty day: grass, maybe a tree, maybe someone walking their dog down
  // the footpath to the next park.
  function drawPark(it, grow, now) {
    if (grow < 0.2) return;
    if (it.tree) mesh(it.lit[5] < 0.5 ? PINE : ROUND, it.x + it.tx, 0, it.z + it.tz, it.lit[6] * 6, grow);
    if (!it.walker) return;
    const t = now * it.ws * 0.5 + it.wp;
    let px, pz, hd;
    if (it.nb.length) {
      const n = it.nb[0], u = (1 - Math.cos(t)) / 2, fwd = Math.sin(t) >= 0 ? 1 : -1;
      px = lerp(it.x, n.x, u); pz = lerp(it.z, n.z, u);
      hd = Math.atan2((n.z - it.z) * fwd, (n.x - it.x) * fwd);
    } else {
      px = it.x + Math.sin(t) * 0.28; pz = it.z + 0.12;
      hd = Math.cos(t) > 0 ? 0 : Math.PI;
    }
    const bob = Math.abs(Math.sin(t * 9)) * 0.012;
    const k = 1.3 * grow;
    const dx = Math.cos(hd), dz = Math.sin(hd);
    const dog = [px + dx * 0.2 * k, pz + dz * 0.2 * k];
    const hand = proj(px + dx * 0.04 * k, 0.15 * k, pz + dz * 0.04 * k), collar = proj(dog[0] + dx * 0.03 * k, 0.07 * k, dog[1] + dz * 0.03 * k);
    const dogFirst = proj(dog[0], 0, dog[1])[2] < proj(px, 0, pz)[2];
    const drawDog = () => mesh(DOG, dog[0], bob * 0.5, dog[1], hd, k);
    if (dogFirst) drawDog();
    mesh(PERSON[Math.floor(it.wp) % PERSON.length], px, bob, pz, hd, k);
    if (!dogFirst) drawDog();
    ctx.strokeStyle = 'rgba(255,80,200,0.7)';
    ctx.lineWidth = 0.6;
    ctx.beginPath(); ctx.moveTo(hand[0], hand[1]); ctx.lineTo(collar[0], collar[1]); ctx.stroke();
  }

  // Cars: low-poly, on the two roads and the cross streets.
  function drawCar(c, e) {
    const a = Math.min(1, e * 1.5);
    const hd = c.ax ? (c.dir > 0 ? Math.PI / 2 : -Math.PI / 2) : (c.dir > 0 ? 0 : Math.PI);
    ctx.globalAlpha = a;
    mesh(CAR[c.m], c.x, 0, c.z, hd, c.sc);
    const f = proj(c.x + Math.cos(hd) * 0.32 * c.sc, 0.1 * c.sc, c.z + Math.sin(hd) * 0.32 * c.sc);
    ctx.globalCompositeOperation = 'lighter';
    const r = Math.max(4, 0.4 * cam.scale * c.sc);
    const g = ctx.createRadialGradient(f[0], f[1], 0, f[0], f[1], r);
    g.addColorStop(0, 'rgba(255,240,200,0.35)');
    g.addColorStop(1, 'rgba(255,240,200,0)');
    ctx.fillStyle = g;
    ctx.fillRect(f[0] - r, f[1] - r, r * 2, r * 2);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }

  // Ships: a low-poly dart with a glowing engine and a long trail.
  function drawShip(sh, e) {
    const y = sh.y + Math.sin(performance.now() / 1000 * sh.bob + sh.p) * 0.15;
    const hd = sh.dir > 0 ? 0 : Math.PI;
    const b = proj(sh.x - sh.dir * 0.36, y, sh.z), t = proj(sh.x - sh.dir * 6, y, sh.z);
    ctx.save();
    ctx.globalAlpha = Math.min(1, e * 1.3);
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createLinearGradient(b[0], b[1], t[0], t[1]);
    g.addColorStop(0, `rgba(${sh.glow},0.6)`);
    g.addColorStop(1, `rgba(${sh.glow},0)`);
    ctx.strokeStyle = g;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(b[0], b[1]); ctx.lineTo(t[0], t[1]); ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
    mesh(SHIP, sh.x, y, sh.z, hd, 1.1);
    ctx.globalCompositeOperation = 'lighter';
    const f = ctx.createRadialGradient(b[0], b[1], 0, b[0], b[1], 7);
    f.addColorStop(0, `rgba(${sh.glow},1)`);
    f.addColorStop(1, `rgba(${sh.glow},0)`);
    ctx.fillStyle = f;
    ctx.fillRect(b[0] - 7, b[1] - 7, 14, 14);
    ctx.restore();
  }

  function size(h) {
    W = wrap.getBoundingClientRect().width;
    H = h;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(H * dpr);
  }

  function inside(pt, p) {
    let on = false;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      const [xi, yi] = p[i], [xj, yj] = p[j];
      if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) on = !on;
    }
    return on;
  }
  function pick(x, y) {
    for (let i = hits.length - 1; i >= 0; i--) if (hits[i].polys.some((p) => inside([x, y], p))) return hits[i].it;
    return null;
  }
  function showTip(tw, x, y) {
    if (!tw) { tip.classList.remove('on'); return; }
    const d = tw.date;
    tip.innerHTML = `<b>${tw.c}</b> ${tw.c === 1 ? 'contribution' : 'contributions'}, ${DAYS[d.getDay()]} ${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
    const w = tip.offsetWidth;
    tip.style.transform = `translate(${Math.max(0, Math.min(W - w, x - w / 2))}px, ${y - 44}px)`;
    tip.classList.add('on');
  }

  function toggle() {
    cam.to = cam.to ? 0 : 1;
    if (cam.to) { cam.ty = VIEW.yaw; cam.tp = VIEW.pitch; }
    cam.zoom = 1; cam.px = 0; cam.py = 0;
    wrap.classList.toggle('d3', Boolean(cam.to));
    wrap.setAttribute('aria-label', cam.to ? 'Flatten the city back to the grid' : 'Show the contributions as a 3D city');
    if (hint) hint.textContent = cam.to ? 'Drag to look around, click to flatten it.' : 'Click it to see the city.';
    hover = null;
    tip.classList.remove('on');
    kick();
  }

  let press = null;
  const local = (e) => { const r = wrap.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  function down(e) {
    press = { x: e.clientX, y: e.clientY, ty: cam.ty, tp: cam.tp, touch: e.pointerType === 'touch', moved: false };
    if (cam.to && e.pointerType !== 'touch') wrap.setPointerCapture(e.pointerId);
  }
  function move(e) {
    if (press && cam.to) {
      const dx = e.clientX - press.x, dy = e.clientY - press.y;
      if (!press.moved && Math.hypot(dx, dy) > 5) { press.moved = true; wrap.classList.add('drag'); tip.classList.remove('on'); }
      if (press.moved) {
        cam.ty = Math.max(YAW[0], Math.min(YAW[1], press.ty + dx * 0.0025));
        if (!press.touch) cam.tp = Math.max(PITCH[0], Math.min(PITCH[1], press.tp + dy * 0.003));
        kick();
        return;
      }
    }
    if (press && press.moved) return;
    const [x, y] = local(e);
    const tw = pick(x, y);
    if (tw !== hover) { hover = tw; redraw(); }
    showTip(tw, x, y);
  }
  function up(e) {
    const p = press;
    press = null;
    wrap.classList.remove('drag');
    if (p && !p.moved && e.type === 'pointerup') toggle();
  }
  function leave() {
    if (press && press.moved) return;
    press = null;
    hover = null;
    tip.classList.remove('on');
    redraw();
  }
  wrap.addEventListener('pointerdown', down);
  wrap.addEventListener('pointermove', move);
  wrap.addEventListener('pointerup', up);
  wrap.addEventListener('pointercancel', up);
  wrap.addEventListener('pointerleave', leave);
  // Scroll zooms the city toward the pointer. Only in the city: on the flat
  // grid the wheel still scrolls the page.
  wrap.addEventListener('wheel', (e) => {
    if (!cam.to || cam.u < 1) return;
    e.preventDefault();
    const [mx, my] = local(e);
    const z0 = cam.zoom, z1 = Math.max(1, Math.min(8, z0 * Math.exp(-e.deltaY * 0.0015)));
    if (z1 === z0) return;
    const cx0 = W / 2, cy0 = (H - LABEL) / 2;
    cam.px = (mx - cx0) - (mx - cx0 - cam.px) * (z1 / z0);
    cam.py = (my - cy0) - (my - cy0 - cam.py) * (z1 / z0);
    cam.zoom = z1;
    cam.px = Math.max(-(z1 - 1) * W * 0.6, Math.min((z1 - 1) * W * 0.6, cam.px));
    cam.py = Math.max(-(z1 - 1) * H * 0.6, Math.min((z1 - 1) * H * 0.6, cam.py));
    tip.classList.remove('on');
    kick();
  }, { passive: false });
  wrap.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } });

  const ro = new ResizeObserver(() => { if (Math.abs(wrap.getBoundingClientRect().width - W) > 0.5) { H = 0; kick(); } });
  ro.observe(wrap);
  const io = new IntersectionObserver(([en]) => { seen = en.isIntersecting; if (seen) kick(); });
  io.observe(wrap);
  const theme = new MutationObserver(() => { redraw(); kick(); });
  theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  step(performance.now());

  return () => { ro.disconnect(); io.disconnect(); theme.disconnect(); cancelAnimationFrame(raf); wrap.remove(); };
}
