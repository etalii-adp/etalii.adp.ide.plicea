/* The effects of a story, drawn on its scene: smoke that rises, sparks that fly, a glow around something and a pulse on
   the ground under it. Each is a few objects of three.js whose look at a moment follows from that moment alone, so that
   an effect is the same wherever the bar of time is dragged to, and stands still while nothing plays. An effect is made
   in metres with Y up, and its holder is turned and sized to the scene it is drawn in. */
import type { EffectKind } from '../story/document';
import type { Three, ThreeKit } from './three';

export interface Drawn {
  readonly object: Three.Object3D;
  /* puts it at a moment, in seconds; reach is how far the thing it is drawn at reaches from its middle, in metres */
  readonly at: (seconds: number, reach: number) => void;
}
const COLOURS: Readonly<Record<EffectKind, string>> = {
  smoke: '#5c636b',
  sparks: '#ff8a1f',
  glow: '#2f8cff',
  pulse: '#ff5a4d',
};
/* a number from 0 to 1 that is the same for the same two numbers: what makes one particle differ from the next */
function chance(one: number, other: number): number {
  const mixed = Math.sin(one * 127.1 + other * 311.7) * 43758.5453;
  return mixed - Math.floor(mixed);
}
const part = (value: number): number => value - Math.floor(value);

/* a soft round dot, where there is a page to draw one on */
function dot({ THREE }: ThreeKit): Three.Texture | null {
  if (typeof document === 'undefined') {
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const pen = canvas.getContext('2d');
  if (!pen) {
    return null;
  }
  const fade = pen.createRadialGradient(32, 32, 0, 32, 32, 32);
  fade.addColorStop(0, 'rgba(255,255,255,1)');
  fade.addColorStop(0.5, 'rgba(255,255,255,0.5)');
  fade.addColorStop(1, 'rgba(255,255,255,0)');
  pen.fillStyle = fade;
  pen.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

function particles(
  kit: ThreeKit,
  count: number,
  colour: string,
  size: number,
  opacity: number,
  place: (index: number, seconds: number, reach: number, to: Float32Array) => void,
): Drawn {
  const { THREE } = kit;
  const places = new Float32Array(count * 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(places, 3));
  const map = dot(kit);
  const material = new THREE.PointsMaterial({
    color: colour,
    size,
    transparent: true,
    opacity,
    depthWrite: false,
    sizeAttenuation: true,
    ...(map ? { map } : {}),
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  return {
    object: points,
    at: (seconds, reach) => {
      for (let index = 0; index < count; index += 1) {
        place(index, seconds, reach, places);
      }
      const held = geometry.getAttribute('position');
      held.needsUpdate = true;
    },
  };
}

/** An effect of a kind, in a colour as #rrggbb (its own where none is given) and of a size, 1 for as it comes. units is
    how many units of the scene a metre is, which the size of a particle is counted in. */
export function effectOf(
  kit: ThreeKit,
  kind: EffectKind,
  colour: string | undefined,
  size: number,
  units: number,
): Drawn {
  const { THREE } = kit;
  const tint = colour && /^#[0-9a-fA-F]{6}$/.test(colour) ? colour : COLOURS[kind];
  if (kind === 'smoke') {
    const count = 70;
    return particles(kit, count, tint, 0.6 * size * units, 0.42, (index, seconds, reach, to) => {
      const age = part(seconds / 3.2 + index / count);
      const turn = chance(index, 1) * Math.PI * 2 + age * 1.5;
      const wide = (0.08 + age * 0.45) * (0.4 + reach * 0.35) * size;
      to[index * 3] = Math.cos(turn) * wide * chance(index, 2);
      to[index * 3 + 1] = age * (1.6 + reach * 0.5) * size;
      to[index * 3 + 2] = Math.sin(turn) * wide * chance(index, 3);
    });
  }
  if (kind === 'sparks') {
    const count = 48;
    return particles(kit, count, tint, 0.2 * size * units, 1, (index, seconds, _reach, to) => {
      const age = part(seconds / (0.7 + chance(index, 4) * 0.5) + chance(index, 5));
      const turn = chance(index, 6) * Math.PI * 2;
      const out = (0.5 + chance(index, 7)) * 1.1 * size;
      const up = (1.2 + chance(index, 8) * 1.4) * size;
      to[index * 3] = Math.cos(turn) * out * age;
      to[index * 3 + 1] = up * age - 2.6 * size * age * age;
      to[index * 3 + 2] = Math.sin(turn) * out * age;
    });
  }
  if (kind === 'glow') {
    const material = new THREE.MeshBasicMaterial({
      color: tint,
      transparent: true,
      opacity: 0.25,
      depthWrite: false,
    });
    const ball = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), material);
    return {
      object: ball,
      at: (seconds, reach) => {
        const beat = 0.5 + 0.5 * Math.sin(seconds * 2.4);
        ball.scale.setScalar(Math.max(0.05, reach) * 1.15 * size * (1 + beat * 0.06));
        material.opacity = 0.14 + beat * 0.14;
      },
    };
  }
  const rings = new THREE.Group();
  const made = [0, 1, 2].map(index => {
    const material = new THREE.MeshBasicMaterial({
      color: tint,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 64), material);
    /* flat on the ground, which is the plane of X and Z here */
    ring.rotation.x = -Math.PI / 2;
    rings.add(ring);
    return { ring, material, index };
  });
  return {
    object: rings,
    at: (seconds, reach) => {
      for (const { ring, material, index } of made) {
        const age = part(seconds / 1.8 + index / made.length);
        ring.scale.setScalar(Math.max(0.05, reach) * size * (0.6 + age * 1.6));
        material.opacity = 0.85 * (1 - age);
      }
    },
  };
}
