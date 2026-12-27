/* The physics of a scene, tried out: a body that is let go falls with the gravity of the scene and comes to rest on
   what collides, a ball rolls off nothing and stays where it lands, what only collides stays where it is, and going
   back to the start puts everything where the file has it. Rapier works it out, here as on a page. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { tryOut, type TriedOut } from '../client/physics';
import type { ThreeKit } from '../client/three';
import { standIn } from '../../../../../../test/support/stand-in';

const kit = standIn<ThreeKit>({ THREE });
/* a yard of 20 by 20 with its top at 0, a crate of 1 that is 5 above it under a group that is moved and scaled, and a
   ball of a radius of 0.5 beside it */
function yard() {
  const root = new THREE.Group();
  /* the viewport shows a stage turned and scaled, which changes nothing of what is worked out */
  root.rotation.x = -Math.PI / 2;
  root.scale.setScalar(0.01);
  const ground = new THREE.Mesh(new THREE.BoxGeometry(20, 0.2, 20));
  ground.position.y = -0.1;
  const group = new THREE.Group();
  group.position.set(2, 0, 0);
  group.scale.setScalar(2);
  const crate = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5));
  crate.position.set(0, 2.75, 0);
  group.add(crate);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.5));
  ball.position.set(-3, 4, 0);
  root.add(ground, group, ball);
  root.updateMatrixWorld(true);
  return { root, ground, crate, ball };
}
/* tries something out at a moment, once Rapier is there */
const at = async (make: (ready: () => void) => TriedOut, seconds: number): Promise<TriedOut> => {
  let tried: TriedOut | undefined;
  await new Promise<void>(resolve => {
    tried = make(resolve);
    tried.at(seconds);
  });
  if (!tried) {
    throw new Error('nothing was tried out');
  }
  return tried;
};

test('a body that is let go falls, comes to rest on what collides, and is put back at the start', async () => {
  const { root, ground, crate, ball } = yard();
  const make = (ready: () => void): TriedOut =>
    tryOut(
      kit,
      { root, bodies: [{ object: crate, mass: 20 }, { object: ball }], fixed: [ground], gravity: [0, -9.81, 0] },
      ready,
    );
  /* after a third of a second both are on their way down: 0.5 * 9.81 * t * t lower, the crate in its group of scale 2 */
  const tried = await at(make, 1 / 3);
  const fallen = (9.81 / 2) * (1 / 3) ** 2;
  assert.ok(Math.abs(ball.position.y - (4 - fallen)) < 0.06, `the ball is at ${ball.position.y}`);
  assert.ok(Math.abs(crate.position.y - (2.75 - fallen / 2)) < 0.03, `the crate is at ${crate.position.y}`);
  /* after five seconds they lie on the ground: the crate of 1 with its middle at 0.5, which is 0.25 in its group */
  tried.at(5);
  assert.ok(Math.abs(crate.position.y - 0.25) < 0.02, `the crate rests at ${crate.position.y}`);
  assert.ok(Math.abs(ball.position.y - 0.5) < 0.03, `the ball rests at ${ball.position.y}`);
  /* the crate tumbles a little as it lands, and lies still close to where it came down */
  assert.ok(
    Math.abs(crate.position.x) < 0.2 && Math.abs(ball.position.x + 3) < 0.05,
    `the crate is at ${crate.position.x}`,
  );
  assert.deepEqual(crate.scale.toArray(), [1, 1, 1]);
  assert.deepEqual(ground.position.toArray(), [0, -0.1, 0]);
  /* an earlier moment is worked out from the start again, and the start is where the file has them */
  tried.at(1 / 3);
  assert.ok(Math.abs(ball.position.y - (4 - fallen)) < 0.06);
  tried.at(0);
  assert.deepEqual(crate.position.toArray(), [0, 2.75, 0]);
  assert.deepEqual(ball.position.toArray(), [-3, 4, 0]);
  tried.at(5);
  tried.rest();
  assert.deepEqual(ball.position.toArray(), [-3, 4, 0]);
});

test('without gravity nothing falls, and gravity along another axis pulls that way', async () => {
  const still = yard();
  await at(
    ready => tryOut(kit, { root: still.root, bodies: [{ object: still.ball }], fixed: [], gravity: [0, 0, 0] }, ready),
    2,
  );
  assert.ok(Math.abs(still.ball.position.y - 4) < 1e-6);
  const aside = yard();
  await at(
    ready => tryOut(kit, { root: aside.root, bodies: [{ object: aside.ball }], fixed: [], gravity: [2, 0, 0] }, ready),
    1,
  );
  assert.ok(Math.abs(aside.ball.position.x - (-3 + 1)) < 0.05, `the ball is at ${aside.ball.position.x}`);
  assert.ok(Math.abs(aside.ball.position.y - 4) < 1e-4);
});
