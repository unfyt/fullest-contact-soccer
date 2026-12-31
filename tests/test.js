// What every test starts from: test('what should happen', () => { ... }).
//
// It's Node's own, with one addition. Bots and kickoffs use Math.random, so each run starts from a different
// seed, and a test that fails says which one. Give it back to see the same thing happen again:
//   SEED=1234 node tests/sim.test.js        (in PowerShell: $env:SEED = 1234; node tests/sim.test.js)
import { test as nodeTest } from 'node:test';
import { seeded } from './random.js';

export { describe } from 'node:test';

const SEED = +(process.env.SEED || Math.floor(Math.random() * 1e6));

export function test(name, play) {
  return nodeTest(name, async (context) => {
    // From the start for each test, so one can be run without the others before it
    Math.random = seeded(SEED);
    try {
      await play(context);
    } catch (error) {
      context.diagnostic(`To see this again, run it with SEED=${SEED}`);
      throw error;
    }
  });
}
