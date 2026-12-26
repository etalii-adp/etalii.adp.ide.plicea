/* Trying out the physics of a scene: its rigid bodies fall and collide with what collides, worked out by Rapier
   (Apache-2.0), which is loaded the first time physics is tried out and not before. Nothing of it is written to the
   file: it moves the objects that are drawn, and puts them back. A body collides as the boxes around its meshes, and
   as a ball where a mesh is a sphere; that is coarse, and enough to see whether a scene stands, falls or topples.
   Everything is worked out in the space of the stage, whatever the viewport does to show it. */
import type RapierModule from '@dimforge/rapier3d-compat';
import type { Three, ThreeKit } from './three';

type Rapier = typeof RapierModule;
/* what is tried out: the objects that are rigid bodies, with their mass where they say one, and those that only
   collide and stand where they are */
export interface Physical {
  readonly root: Three.Object3D;
  readonly bodies: ReadonlyArray<{ readonly object: Three.Object3D; readonly mass?: number }>;
  readonly fixed: readonly Three.Object3D[];
  /* how things fall, in units of the stage a second squared */
  readonly gravity: readonly [number, number, number];
}
export interface TriedOut {
  /* puts every body where it is so many seconds after it was let go; 0 is where the file has it */
  readonly at: (seconds: number) => void;
  /* puts every body back where the file has it */
  readonly rest: () => void;
}
const STEP = 1 / 60;
let loading: Promise<Rapier> | undefined;
const rapier = (): Promise<Rapier> =>
  (loading ??= import('@dimforge/rapier3d-compat').then(async module => {
    await module.default.init();
    return module.default;
  }));

interface Kept {
  readonly object: Three.Object3D;
  readonly position: Three.Vector3;
  readonly quaternion: Three.Quaternion;
  readonly scale: Three.Vector3;
}

/** The physics of some objects, tried out. ready is told once Rapier is there, to draw again. */
export function tryOut({ THREE }: ThreeKit, physical: Physical, ready: () => void): TriedOut {
  const { root } = physical;
  const kept: Kept[] = physical.bodies.map(({ object }) => ({
    object,
    position: object.position.clone(),
    quaternion: object.quaternion.clone(),
    scale: object.scale.clone(),
  }));
  let engine: Rapier | undefined;
  let world: RapierModule.World | undefined;
  let moving: Array<{ object: Three.Object3D; body: RapierModule.RigidBody; scale: Three.Vector3 }> = [];
  let done = 0;
  let wanted = 0;

  const rest = (): void => {
    for (const one of kept) {
      one.object.position.copy(one.position);
      one.object.quaternion.copy(one.quaternion);
      one.object.scale.copy(one.scale);
    }
    world?.free();
    world = undefined;
    moving = [];
    done = 0;
  };
  /* where an object is in the space of the stage */
  const inStage = (object: Three.Object3D): Three.Matrix4 =>
    new THREE.Matrix4().copy(root.matrixWorld).invert().multiply(object.matrixWorld);
  /* the colliders of the meshes under an object, in a frame that stands where the object does, without its scale */
  const colliders = (
    rapierNow: Rapier,
    object: Three.Object3D,
    frame: Three.Matrix4,
    skip: ReadonlySet<Three.Object3D>,
  ): RapierModule.ColliderDesc[] => {
    const made: RapierModule.ColliderDesc[] = [];
    const toFrame = new THREE.Matrix4().copy(frame).invert();
    const visit = (one: Three.Object3D): void => {
      if (one !== object && skip.has(one)) {
        return;
      }
      const mesh = one as Three.Mesh;
      if ('isMesh' in one) {
        mesh.geometry.computeBoundingBox();
        const box = mesh.geometry.boundingBox;
        if (box && !box.isEmpty()) {
          const within = new THREE.Matrix4().multiplyMatrices(toFrame, inStage(mesh));
          const position = new THREE.Vector3();
          const quaternion = new THREE.Quaternion();
          const scale = new THREE.Vector3();
          within.decompose(position, quaternion, scale);
          const half = box.getSize(new THREE.Vector3()).multiplyScalar(0.5).multiply(scale);
          const centre = box.getCenter(new THREE.Vector3()).applyMatrix4(within);
          const sizes = [Math.abs(half.x), Math.abs(half.y), Math.abs(half.z)].map(size => Math.max(size, 1e-4));
          const shape =
            mesh.geometry.type === 'SphereGeometry'
              ? rapierNow.ColliderDesc.ball(Math.max(...sizes))
              : rapierNow.ColliderDesc.cuboid(sizes[0] ?? 1e-4, sizes[1] ?? 1e-4, sizes[2] ?? 1e-4);
          made.push(
            shape
              .setTranslation(centre.x, centre.y, centre.z)
              .setRotation({ x: quaternion.x, y: quaternion.y, z: quaternion.z, w: quaternion.w })
              .setRestitution(0.2)
              .setFriction(0.7),
          );
        }
      }
      for (const child of one.children) {
        visit(child);
      }
    };
    visit(object);
    return made;
  };
  const begin = (rapierNow: Rapier): void => {
    rest();
    root.updateMatrixWorld(true);
    const [x, y, z] = physical.gravity;
    const now = new rapierNow.World({ x, y, z });
    now.timestep = STEP;
    const bodies = new Set(physical.bodies.map(one => one.object));
    for (const { object, mass } of physical.bodies) {
      const position = new THREE.Vector3();
      const quaternion = new THREE.Quaternion();
      const scale = new THREE.Vector3();
      inStage(object).decompose(position, quaternion, scale);
      const frame = new THREE.Matrix4().compose(position, quaternion, new THREE.Vector3(1, 1, 1));
      const shapes = colliders(rapierNow, object, frame, bodies);
      if (!shapes.length) {
        continue;
      }
      const body = now.createRigidBody(
        rapierNow.RigidBodyDesc.dynamic()
          .setTranslation(position.x, position.y, position.z)
          .setRotation({ x: quaternion.x, y: quaternion.y, z: quaternion.z, w: quaternion.w })
          /* what falls fast does not pass through what is thin, as the ground of a yard */
          .setCcdEnabled(true),
      );
      for (const shape of shapes) {
        now.createCollider(mass && mass > 0 ? shape.setMass(mass / shapes.length) : shape, body);
      }
      moving.push({ object, body, scale });
    }
    const ground = now.createRigidBody(rapierNow.RigidBodyDesc.fixed());
    const identity = new THREE.Matrix4();
    for (const object of physical.fixed) {
      for (const shape of colliders(rapierNow, object, identity, bodies)) {
        now.createCollider(shape, ground);
      }
    }
    world = now;
  };
  const show = (): void => {
    for (const { object, body, scale } of moving) {
      const at = body.translation();
      const turned = body.rotation();
      const stage = new THREE.Matrix4().compose(
        new THREE.Vector3(at.x, at.y, at.z),
        new THREE.Quaternion(turned.x, turned.y, turned.z, turned.w),
        scale,
      );
      const parent = object.parent ? inStage(object.parent).invert() : new THREE.Matrix4();
      /* its size stays as the file has it, to the last digit */
      parent.multiply(stage).decompose(object.position, object.quaternion, new THREE.Vector3());
      object.updateMatrixWorld(true);
    }
  };
  const go = (seconds: number): void => {
    if (!engine) {
      return;
    }
    if (!world || seconds < done - STEP / 2) {
      begin(engine);
    }
    while (world && done + STEP / 2 < seconds) {
      world.step();
      done += STEP;
    }
    show();
  };
  return {
    at: seconds => {
      wanted = seconds;
      if (engine) {
        go(seconds);
      } else {
        void rapier().then(module => {
          if (!engine) {
            engine = module;
            go(wanted);
            ready();
          }
        });
      }
    },
    rest,
  };
}
