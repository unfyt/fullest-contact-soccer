// How each pickup looks, sounds and is explained. The rules for them are in sim/items.js and sim.js.
import { T } from './setup.js';
import { fuse, mesh } from './scene.js';

const cowboy = parent => {                       // whoever holds the gun wears the hat
  const g = new T.Group(); parent.add(g);
  mesh(new T.CylinderGeometry(0.62, 0.66, 0.06, 9), 0x3a2418, 0, 0.2, 0, g); mesh(new T.CylinderGeometry(0.24, 0.35, 0.3, 7), 0x3a2418, 0, 0.36, 0, g); mesh(new T.CylinderGeometry(0.355, 0.365, 0.08, 7), 0xf0653f, 0, 0.26, 0, g); return fuse(g);
};
const pistol = parent => { const g = new T.Group(); parent.add(g); mesh(new T.BoxGeometry(0.16, 0.7, 0.18), 0x3d4a86, 0, -0.3, 0.06, g); mesh(new T.BoxGeometry(0.11, 0.14, 0.26), 0x8a5a34, 0, 0, -0.06, g); return fuse(g); };

// worn goes on the head and replaces the player's own hair or hat. held goes in the left hand.
export const KIT = {
  gun: {
    worn: cowboy, held: pistol, word: 'YEEHAW', jingle: [523, 659, 784],
    help: ['The gun', 'A hat and pistol drop onto the court every so often. Run over it to pick it up. You get six shots, and any hit that floors you knocks it loose for someone else.'],
  },
};
