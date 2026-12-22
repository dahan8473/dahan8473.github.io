// What you can look at and click. Boxes are in the measured room's own metres:
// x from the desk wall, y from the closet wall towards the window, z up.
export type Box = [number, number, number, number, number, number]; // x0 x1 y0 y1 z0 z1
export type Thing = { id: string; name: string; box: Box; text?: string; href?: string; go?: string; act?: string; far?: number };
export const THINGS: Thing[] = [
  { id: 'monitor', name: 'Computer', box: [0.02, 0.2, 2.78, 3.45, 0.88, 1.29], act: 'monitor' },
  { id: 'laptop', name: 'Laptop', box: [0.14, 0.5, 3.8, 4.16, 0.76, 1.0], text: 'The front page of the normal site has a talking head of me. Ask it anything.', href: '/', go: 'Talk to the head' },
  { id: 'guitar', name: 'Guitar', box: [1.58, 2.64, 2.03, 2.5, 0.5, 0.66], act: 'guitar', text: 'I’ve competed nationally and played Carnegie Hall. Press play for a recording of me.', href: '/hobbies/guitar/', go: 'Guitar page' },
  { id: 'gloves', name: 'Gloves', box: [0.62, 0.9, -1.37, -1.04, 1.2, 1.58], text: 'I started training Muay Thai in 2024, because a friend dragged me to our local gym.', href: '/hobbies/muay-thai/', go: 'Muay Thai page' },
  { id: 'camera', name: 'Camera', box: [0.34, 0.5, 2.46, 2.64, 0.76, 0.87], text: 'My kit: two cameras, a lens, a drone and a mic.', href: '/hobbies/photography/', go: 'Photography page' },
  { id: 'drone', name: 'Drone', box: [3.12, 3.38, 0.44, 0.76, 0.6, 0.72], text: 'I make videos, mostly reels for Tethos.', href: '/hobbies/video/', go: 'Video page' },
  { id: 'racket', name: 'Racket', box: [0, 0.24, 1.26, 1.56, 0, 0.7], text: 'Badminton was my main sport all through high school.', href: '/hobbies/badminton/', go: 'Badminton page' },
  { id: 'suitcase', name: 'Suitcase', box: [1.24, 2.29, 0.62, 1.42, 0, 0.16], text: 'Eight countries so far, and a list I’m behind on.', href: '/hobbies/travel/', go: 'Travel page' },
  { id: 'prints', name: 'Prints', box: [0, 0.03, 2.78, 3.27, 1.28, 1.74], text: 'Photos I took, and a koi pond I painted.', href: '/hobbies/photography/', go: 'Photography page' },
  { id: 'painting', name: 'Mountains', box: [3.4, 3.46, 2.41, 3.3, 1.5, 2.11], text: 'Thirteen hikes so far, newest first.', href: '/hobbies/hiking/', go: 'Hiking page' },
  { id: 'poster', name: 'Boxing mouse', box: [0.85, 0.9, -0.79, -0.48, 1.27, 1.58], text: 'It hangs by my door. This one is redrawn for the site.', href: '/hobbies/muay-thai/', go: 'Muay Thai page' },
  { id: 'closet', name: 'Closet', box: [1.4, 3.05, -0.74, -0.12, 0.75, 1.66], act: 'closet' },
  { id: 'shirt', name: 'Sweater', box: [2.25, 2.42, -0.7, -0.18, 0.74, 1.66], text: 'I make clothes too. Kunlun is my label, built on Shan Hai Jing mythology.', href: '/kunlun/', go: 'Kunlun' },
  { id: 'list', name: 'Packing list', box: [0.36, 0.55, 3.5, 3.74, 0.76, 0.8], act: 'list' },
  { id: 'shuttle', name: 'Shuttle', box: [0.1, 0.25, 2.62, 2.78, 0, 0.08], act: 'shuttle' },
  { id: 'chair', name: 'Chair', box: [0.52, 1.18, 3.54, 4.19, 0, 0.82], act: 'fix' }, { id: 'slippers', name: 'Slippers', box: [1.08, 1.39, 2.49, 2.75, 0, 0.1], act: 'fix' }, { id: 'pillow', name: 'Pillow', box: [2.77, 3.34, 2, 2.73, 0.57, 0.75], act: 'fix' },
  { id: 'lamp0', name: 'Lamp', box: [3.1, 3.44, 1.36, 1.77, 0.5, 1.22], act: 'lamp0' },
  { id: 'lamp1', name: 'Lamp', box: [3.1, 3.44, 3.87, 4.3, 0.5, 1.22], act: 'lamp1', far: 4.4 },
  { id: 'desklamp', name: 'Desk lamp', box: [0.02, 0.42, 3.82, 4.14, 1.02, 1.42], act: 'desk' },
  { id: 'speakers', name: 'Speaker', box: [0.03, 0.17, 3.39, 3.51, 0.76, 0.89], act: 'led' },
  { id: 'switch', name: 'Light switch', box: [0.84, 0.9, -0.97, -0.86, 1.23, 1.39], act: 'main' },
  { id: 'mirror', name: 'Mirror', box: [3.38, 3.46, 0.06, 0.863, 0.62, 1.7], text: 'No, you’re not in it.' },
  { id: 'door', name: 'Door', box: [0.04, 0.81, -1.5, -1.3, 0, 2.03], act: 'door', far: 3.2 }
];
// solid things on the floor: x0 x1 y0 y1. You are a 32 cm wide circle.
export type Flat = [number, number, number, number];
export const SOLID: Flat[] = [
  [0, 0.55, 2.05, 4.34], [1.44, 3.45, 1.95, 3.86], [3.04, 3.45, 1.39, 1.9], [3.0, 3.45, 3.84, 4.34], [3.13, 3.45, 0.12, 1.03], [0.58, 1.03, 2.86, 3.3], [0.6, 1.12, 3.6, 4.13], [0.17, 0.43, 1.69, 1.95], [3.02, 3.12, -0.2, 0.25], [1.42, 1.52, -0.2, 0.25], [1.24, 2.29, 0.62, 1.42], [2.07, 2.63, -0.6, -0.2], [0, 0.18, 1.26, 1.46], [1.4, 1.92, -0.66, -0.16], [2.72, 3.14, -0.56, -0.16], [1.02, 3.45, -0.74, -0.42]
];
// the same floor when you are 15 cm tall: now you fit under the desk and between the chair legs
export const SOLID_SMALL: Flat[] = [
  [0, 0.5, 2.84, 3.74], [0, 0.5, 4.08, 4.11], [0.17, 0.37, 2.25, 2.55], [0.03, 0.09, 2.49, 2.75], [1.44, 3.45, 1.95, 3.86], [3.04, 3.45, 1.39, 1.9], [3.0, 3.45, 3.84, 4.34], [3.13, 3.45, 0.12, 1.03], [0.57, 0.62, 2.84, 2.89], [1.02, 1.07, 2.89, 2.94], [0.55, 0.6, 3.25, 3.3], [1.0, 1.05, 3.25, 3.3], [0.17, 0.43, 1.69, 1.95], [3.02, 3.12, -0.2, 0.25], [1.42, 1.52, -0.2, 0.25], [1.24, 2.29, 0.62, 1.42], [2.07, 2.63, -0.6, -0.2], [0, 0.18, 1.26, 1.46], [1.4, 1.92, -0.66, -0.16], [2.72, 3.14, -0.56, -0.16], [1.09, 1.38, 2.5, 2.74]
];
export const SOLID_EMPTY: Flat[] = [[3.02, 3.12, -0.2, 0.25], [1.42, 1.52, -0.2, 0.25], [1.74, 2.3, 0.6, 1.42]];
export const WALLS: [number, number, number, number][] = [
  [-1, 0, -4, 5], [3.45, 5, -1, 5], [-1, 5, 4.34, 5], [0.887, 1.45, -4, 0], [3.1, 5, -1, 0], [-1, 0.06, -4, -1.42], [0.79, 2, -4, -1.42], [0.9, 5, -4, -0.74]
];
export const TRACKS = [
  { src: '/media/guitar/capricho-arabe.mp3', title: 'Capricho Árabe, Francisco Tárrega' },
  { src: '/media/guitar/tango-en-skai.mp3', title: 'Tango en Skaï, Roland Dyens' },
  { src: '/media/guitar/marieta.mp3', title: 'Marieta, Francisco Tárrega' },
  { src: '/media/guitar/frog-galliard.mp3', title: 'The Frog Galliard, John Dowland' }
];
