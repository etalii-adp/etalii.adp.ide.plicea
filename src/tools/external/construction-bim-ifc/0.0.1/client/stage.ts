/* What the 3D view draws of a model: a group of three.js for each element, at the place of the element and marked with
   its id, so that the viewport of the scene library can pick it and move it. */
import type { Three, ThreeKit } from '../../../../libraries/library-scene/0.0.1/client/public';
import { elementsOf } from '../format/elements';
import type { Model } from '../format/model';
import { lookOfMaterial, materialsOf, shapeOf, type Look } from '../format/shapes/shapes';
import { normalOf, type Face } from '../format/shapes/solids';
import type { Vec3 } from '../format/shapes/vectors';

/* what an element is drawn in that no material and no style gives a colour */
const PLAIN: ReadonlyArray<readonly [type: string, look: Look]> = [
  ['IfcSpace', { colour: [0.45, 0.65, 0.95], clear: 0.85 }],
  ['IfcWindow', { colour: [0.62, 0.78, 0.86], clear: 0.5 }],
  ['IfcCurtainWall', { colour: [0.62, 0.78, 0.86], clear: 0.4 }],
  ['IfcDoor', { colour: [0.52, 0.36, 0.23], clear: 0 }],
  ['IfcSlab', { colour: [0.68, 0.68, 0.66], clear: 0 }],
  ['IfcRoof', { colour: [0.5, 0.4, 0.38], clear: 0 }],
  ['IfcColumn', { colour: [0.6, 0.62, 0.66], clear: 0 }],
  ['IfcBeam', { colour: [0.6, 0.62, 0.66], clear: 0 }],
  ['IfcStair', { colour: [0.72, 0.68, 0.6], clear: 0 }],
];
const USUAL: Look = { colour: [0.86, 0.84, 0.8], clear: 0 };
/* above this many faces the edges are left out: they cost more than they show */
const MOST_EDGED = 40_000;

export interface Staged {
  readonly root: Three.Group;
  /** the kinds of shape that are in the file and are not drawn, each with how often */
  readonly missed: readonly string[];
}

const pointsOf = (faces: readonly Face[], from: Vec3): { places: Float32Array; normals: Float32Array } => {
  const corners = faces.reduce((sum, face) => sum + Math.max(0, face.length - 2) * 3, 0);
  const places = new Float32Array(corners * 3);
  const normals = new Float32Array(corners * 3);
  let at = 0;
  for (const face of faces) {
    const normal = normalOf(face);
    for (let corner = 1; corner < face.length - 1; corner++) {
      for (const point of [face[0], face[corner], face[corner + 1]]) {
        const [x, y, z] = point ?? from;
        places.set([x - from[0], y - from[1], z - from[2]], at);
        normals.set(normal, at);
        at += 3;
      }
    }
  }
  return { places, normals };
};

/** Builds what is drawn of a model: all of it, or what stands on some storeys. */
export function stageOf({ THREE }: ThreeKit, model: Model, storeys?: ReadonlySet<string>): Staged {
  const root = new THREE.Group();
  const materials = new Map<string, Three.MeshStandardMaterial>();
  const materialOf = ({ colour: [red, green, blue], clear }: Look): Three.MeshStandardMaterial => {
    const key = [red, green, blue, clear].join(' ');
    let made = materials.get(key);
    if (!made) {
      made = new THREE.MeshStandardMaterial({
        color: new THREE.Color().setRGB(red, green, blue, THREE.SRGBColorSpace),
        roughness: 0.85,
        side: THREE.DoubleSide,
        ...(clear > 0 ? { transparent: true, opacity: Math.max(0.08, 1 - clear), depthWrite: false } : {}),
      });
      materials.set(key, made);
    }
    return made;
  };
  const edge = new THREE.LineBasicMaterial({ color: 0x20242a, transparent: true, opacity: 0.45 });
  const missed = new Map<string, number>();
  let faces = 0;
  for (const one of elementsOf(model)) {
    const entity = model.get(one.id);
    if (!entity || (storeys && !storeys.has(one.storey ?? ''))) {
      continue;
    }
    const shape = shapeOf(model, entity);
    for (const kind of shape.missed) {
      missed.set(kind, (missed.get(kind) ?? 0) + 1);
    }
    const usual = PLAIN.find(([type]) => model.is(entity, type))?.[1] ?? USUAL;
    const isSpace = model.is(entity, 'IfcSpace');
    /* a style on the shape goes before the colour of the material, and that before what is usual */
    const made = lookOfMaterial(model, materialsOf(model, entity)[0]) ?? usual;
    const group = new THREE.Group();
    group.name = one.name;
    group.userData.key = one.id;
    group.position.set(...one.at);
    for (const part of shape.parts) {
      faces += part.faces.length;
      const { places, normals } = pointsOf(part.faces, one.at);
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(places, 3));
      geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
      const mesh = new THREE.Mesh(
        geometry,
        materialOf(isSpace ? { ...usual, ...part.look, clear: 0.85 } : (part.look ?? made)),
      );
      if (isSpace) {
        /* a room is seen through and clicked through: what stands in it is what a click is for */
        mesh.raycast = () => undefined;
      } else if (faces < MOST_EDGED) {
        const lines = new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 25), edge);
        lines.raycast = () => undefined;
        group.add(lines);
      }
      group.add(mesh);
    }
    root.add(group);
  }
  return {
    root,
    missed: [...missed].map(([kind, count]) => (count > 1 ? `${count} × ${kind}` : kind)),
  };
}
