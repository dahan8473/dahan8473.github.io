// The game: one evening of packing, before the exchange in Singapore that the home page lists. Every time you leave by the door you walk back into the same room,
// with something changed. Things go into the suitcase until there is nothing left but the room.
import * as THREE from 'three';
import type { Mood } from './surfaces';

export type Room = Mood & { say: string; hint: string; locked: string; need: string[]; screen: string[] };
export const ROOMS: Room[] = [
  { on: { lamp0: 1, lamp1: 1, desk: 1, screen: 0.62, led: 1, moon: 0.35 }, exposure: 1.05, need: ['guitar', 'gloves'], say: 'Help me pack. The guitar and the gloves go first.', hint: 'The guitar is on the bed. The gloves hang by the door.', locked: 'Not yet. The guitar and the gloves come with us.', screen: ['whoami', 'David Liu', '4th-year software engineering, Western University', 'Founder and president of Tethos'] },
  { on: { desk: 1, screen: 1, led: 1, moon: 0.4 }, exposure: 1.5, need: ['prints', 'camera'], say: 'The photos are gone from the wall.', hint: 'Pick up the camera. Look at the wall above the computer.', locked: 'Not without the photos.', screen: ['cat tethos.txt', 'A student-run nonprofit dev studio.', '100+ devs, 2 chapters, 20+ projects shipped', '$500k+ saved for nonprofits'] },
  { on: { moon: 5 }, exposure: 5, need: ['drone'], say: 'The power is out. Something is buzzing.', hint: 'Follow the buzzing.', locked: 'Something is still flying around in here.', screen: ['', '', '', ''] },
  { on: { lamp1: 1, desk: 1, led: 1, screen: 0.6, moon: 0.4 }, exposure: 1.3, need: ['racket'], say: 'Either the room got big, or you got small.', hint: 'The racket leans by the air purifier. Its shuttle rolled under the desk.', locked: 'The racket is still here. So is its shuttle.', screen: ['open kunlun', 'A bilingual clothing brand', 'built on Shan Hai Jing mythology', ''] },
  { on: { lamp0: 1, closet: 1, led: 1, screen: 0.6, moon: 0.4 }, exposure: 1.15, need: ['laptop', 'shirt'], say: 'Four things are wrong in here.', hint: 'Look up. Look at the walls.', locked: 'Something in here is still wrong.', screen: ['diff room/ room/', '4 differences', '', ''] },
  { on: { moon: 1 }, exposure: 9, need: [], say: 'That was all of it.', hint: 'The suitcase is ready.', locked: '', screen: ['', '', '', ''] }
];
export const LAST = ROOMS.length - 1;

// Blender's axes to three's, for a turn given by where x, y and z should point.
const turn = (x: number[], y: number[], z: number[]) => { const c = new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1); const m = new THREE.Matrix4().set(x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, 0, 0, 0, 1); return new THREE.Quaternion().setFromRotationMatrix(c.clone().multiply(m).multiply(c.clone().invert())); };
const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1], neg = (v: number[]) => v.map((n) => -n);
// Where each thing goes: metres from the middle of the open suitcase (the lid lies at x -0.51), how it is turned, how much it shrinks, and how far its shadow reaches.
export type Item = { id: string; label: string; node: string; to: [number, number, number]; q: THREE.Quaternion; k: number; reach: number };
export const ITEMS: Item[] = [
  { id: 'guitar', label: 'Guitar', node: 'i_guitar', to: [0.1, 0.0, 0.075], q: turn(Y, neg(X), Z), k: 0.66, reach: 0.55 },
  { id: 'gloves', label: 'Boxing gloves', node: 'i_gloves', to: [-0.14, 0.21, 0.08], q: turn(Z, X, Y), k: 0.55, reach: 0.35 },
  { id: 'prints', label: 'Photos', node: 'i_prints', to: [-0.42, -0.16, 0.115], q: turn(Z, Y, neg(X)), k: 0.5, reach: 0.3 },
  { id: 'camera', label: 'Camera', node: 'i_camera', to: [-0.15, 0.03, 0.065], q: turn(Y, neg(X), Z), k: 0.95, reach: 0.18 },
  { id: 'drone', label: 'Drone', node: 'i_drone', to: [-0.14, -0.18, 0.05], q: turn(X, Y, Z), k: 0.7, reach: 0.25 },
  { id: 'racket', label: 'Racket', node: 'i_racket', to: [-0.64, 0.0, 0.13], q: turn(X, Z, neg(Y)), k: 0.98, reach: 0.4 },
  { id: 'laptop', label: 'Laptop', node: 'i_laptop', to: [-0.1, -0.2, 0.09], q: turn(X, Y, Z), k: 0.78, reach: 0.35 },
  { id: 'shirt', label: 'Sweater', node: 'i_shirt', to: [-0.44, 0.12, 0.13], q: turn(Z, X, Y), k: 0.5, reach: 0.5 }
];
