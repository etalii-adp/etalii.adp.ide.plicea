/* Runs the tests of test/parts.mjs, one after the other, and stops at the first that fails:

     node test/part.mjs "<part>" ["<part>" ...]   what those parts run in the Build workflow
     node test/part.mjs                            every test once (npm test)
     node test/part.mjs --list ["<part>" ...]      says what would run, and runs nothing */
import { spawnSync } from 'node:child_process';
import { everyTest, testsOfPart } from './parts.mjs';

const given = process.argv.slice(2);
const parts = given.filter(one => one !== '--list');
const tests = parts.length ? parts.flatMap(testsOfPart) : everyTest();
const named = ({ run, args, env }) =>
  [...Object.entries(env).map(([name, value]) => `${name}=${value}`), 'node', run, ...args].join(' ');

for (const test of tests) {
  console.log(`\n=== ${named(test)}`);
  if (given.includes('--list')) {
    continue;
  }
  const ran = spawnSync(process.execPath, [test.run, ...test.args], {
    stdio: 'inherit',
    env: { ...process.env, ...test.env },
  });
  if (ran.status !== 0) {
    console.error(`\n=== FAILED ${named(test)}${ran.signal ? ` (${ran.signal})` : ''}`);
    process.exit(ran.status ?? 1);
  }
}
