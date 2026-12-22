// Moving and looking. Keys and mouse on a computer; on a phone, drag to look and tap the floor to walk.
import * as THREE from 'three';
import { SOLID, SOLID_EMPTY, SOLID_SMALL, WALLS, type Flat } from './things';
export class Walk {
  x = 0.5; y = 0.55; yaw = -0.7; pitch = -0.1; vx = 0; vy = 0; eye = 1.45; size = 1; solid: Flat[] = SOLID; bob = 0; dist = 0; enabled = false; doorOpen = false; target: { x: number; y: number } | null = null; locked = false; moved = 0; dragging = false; private keys = new Set<string>(); private ac = new AbortController(); private tYaw = -0.7; private tPitch = -0.1; onStep = () => {}; onTap = (_x: number, _y: number, _touch: boolean) => {}; calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  constructor(private el: HTMLElement) {
    const s = { signal: this.ac.signal }; const K = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'KeyQ', 'KeyE'];
    addEventListener('keydown', (e) => { if (!this.enabled || e.metaKey || e.ctrlKey || e.altKey || !K.includes(e.code)) return; this.keys.add(e.code); this.target = null; e.preventDefault(); }, s);
    addEventListener('keyup', (e) => this.keys.delete(e.code), s); addEventListener('blur', () => this.keys.clear(), s);
    let id = -1, sx = 0, sy = 0, lx = 0, ly = 0, t0 = 0;
    el.addEventListener('pointerdown', (e) => { if (!this.enabled || this.locked) return; id = e.pointerId; sx = lx = e.clientX; sy = ly = e.clientY; t0 = e.timeStamp; this.moved = 0; try { el.setPointerCapture(id); } catch { /* gone already */ } }, s);
    el.addEventListener('pointermove', (e) => { if (!this.enabled) return; if (this.locked) { this.look(e.movementX * -0.0021, e.movementY * -0.0021); return; } if (e.pointerId !== id) return; const k = e.pointerType === 'touch' ? 0.0052 : 0.0034; this.moved = Math.max(this.moved, Math.hypot(e.clientX - sx, e.clientY - sy)); if (this.moved > 5) { this.dragging = true; this.look((e.clientX - lx) * k, (e.clientY - ly) * k); } lx = e.clientX; ly = e.clientY; }, s);
    const up = (e: PointerEvent) => { if (e.pointerId !== id) return; id = -1; this.dragging = false; if (e.type === 'pointerup' && this.moved <= 6 && e.timeStamp - t0 < 600) this.onTap(e.clientX, e.clientY, e.pointerType !== 'mouse'); }; el.addEventListener('pointerup', up, s); el.addEventListener('pointercancel', up, s);
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === el; this.keys.clear(); }, s); el.addEventListener('click', () => { if (this.locked && this.enabled) this.onTap(-1, -1, false); }, s);
  }
  // full height, or 15 cm tall, or full height in an empty room
  as(kind: 'tall' | 'small' | 'empty') { this.size = kind === 'small' ? 0.093 : 1; this.eye = 1.45 * this.size; this.solid = kind === 'small' ? SOLID_SMALL : kind === 'empty' ? SOLID_EMPTY : SOLID; }
  look(dx: number, dy: number) { this.tYaw += dx; this.tPitch = Math.max(-1.35, Math.min(1.3, this.tPitch + dy)); }
  face(yaw: number, pitch: number, now = false) { let d = (yaw - this.tYaw) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; this.tYaw += d; this.tPitch = pitch; if (now) { this.yaw = this.tYaw; this.pitch = pitch; } }
  free(x: number, y: number) {
    const R = this.size < 1 ? 0.035 : 0.16;
    const hit = ([a, b, c, d]: number[]) => { const dx = Math.max(a - x, 0, x - b), dy = Math.max(c - y, 0, y - d); return dx * dx + dy * dy < R * R; };
    return !WALLS.some(hit) && !this.solid.some(hit) && !(this.doorOpen ? hit([0, 0.16, -1.42, -0.66]) : hit([0, 0.89, -1.7, -1.41]));
  }
  update(dt: number) {
    const k = (c: string) => (this.keys.has(c) ? 1 : 0); let f = Math.max(k('KeyW'), k('ArrowUp')) - Math.max(k('KeyS'), k('ArrowDown')), r = k('KeyD') - k('KeyA'); const turn = Math.max(k('ArrowLeft'), k('KeyQ')) - Math.max(k('ArrowRight'), k('KeyE')); if (turn) this.look(turn * dt * 1.7, 0);
    const q = this.calm ? 1 : 1 - Math.exp(-dt * 22); this.yaw += (this.tYaw - this.yaw) * q; this.pitch += (this.tPitch - this.pitch) * q; if (!this.enabled) { this.vx = this.vy = 0; return; }
    const pace = this.size < 1 ? 0.45 : 1, stride = this.size < 1 ? 0.14 : 0.6, top = (this.keys.has('ShiftLeft') ? 1.9 : 1.1) * pace, sn = Math.sin(this.yaw), cs = Math.cos(this.yaw); let wx = 0, wy = 0; const n = Math.hypot(f, r) || 1; // yaw 0 looks to the window; turning left is positive
    wx = (-sn * f + cs * r) / n * top; wy = (cs * f + sn * r) / n * top;
    if (this.target && !f && !r) { const dx = this.target.x - this.x, dy = this.target.y - this.y, d = Math.hypot(dx, dy); if (d < 0.06) this.target = null; else { const s = Math.min(top, d * 3.5); wx = dx / d * s; wy = dy / d * s; } }
    const a = 1 - Math.exp(-dt * 11); this.vx += (wx - this.vx) * a; this.vy += (wy - this.vy) * a; const ox = this.x, oy = this.y, mx = this.vx * dt, my = this.vy * dt;
    if (this.free(this.x + mx, this.y + my)) { this.x += mx; this.y += my; } else if (this.free(this.x + mx, this.y)) { this.x += mx; this.vy = 0; } else if (this.free(this.x, this.y + my)) { this.y += my; this.vx = 0; } else { this.vx = this.vy = 0; this.target = null; }
    const m = Math.hypot(this.x - ox, this.y - oy); if (this.target && m < 0.0002 && Math.hypot(wx, wy) > 0.2) this.target = null; const before = Math.floor(this.dist / stride); this.dist += m; if (Math.floor(this.dist / stride) !== before) this.onStep(); const sp = Math.min(1, m / Math.max(dt, 1e-4) / (1.1 * pace)); this.bob += (sp - this.bob) * (1 - Math.exp(-dt * 8));
  }
  place(cam: THREE.PerspectiveCamera, time: number) { const b = (this.calm ? 0 : this.bob) * Math.max(0.2, this.size), p = this.dist / (this.size < 1 ? 0.14 : 0.6) * Math.PI; const z = this.eye + b * 0.016 * Math.cos(p * 2) + (this.calm ? 0 : 0.0035 * this.size * Math.sin(time * 1.25)); const s = b * 0.008 * Math.cos(p); cam.position.set(this.x + s * Math.cos(this.yaw), z, -this.y - s * Math.sin(this.yaw)); cam.rotation.set(this.pitch, this.yaw, this.calm ? 0 : b * 0.0022 * Math.cos(p), 'YXZ'); }
  dispose() { this.ac.abort(); if (document.pointerLockElement === this.el) document.exitPointerLock(); }
}
