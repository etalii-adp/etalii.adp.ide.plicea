/* A USD layer as objects the viewport draws: every prim a group that stands where the prim says, marked with the
   prim's path, with what the prim is inside it: a mesh, one of the shapes, a light, a camera, or the model or the
   layer it refers to, which is read from the file beside it. The variant a prim chooses is shown, a sublayer brings the
   prims the layer does not write itself, and what moves over time is placed anew for each time.

   What OpenUSD composes beyond that is not: inherits, specializes, instancing, and opinions of several layers about one
   property. Such a scene shows what this layer says of it. */
import {
  assetsOf,
  isDictionary,
  isNumbers,
  metaOf,
  numbersOf,
  propertyOf,
  readUsd,
  textsOf,
  type UsdLayer,
  type UsdPrim,
  type UsdProperty,
} from '../usd/read';
import { leavesProject, relative } from '../usd/findings';
import { animated, transformOf, valueAt, type XformOp } from '../usd/xform';
import { groupOf } from '../usd/schema';
import { loadGltf, type Files } from './gltf-stage';
import type { Three, ThreeKit } from './three';
import { asText } from '../../../../../core/platform/as-text';

export interface Stage {
  readonly root: Three.Group;
  readonly zUp: boolean;
  readonly metersPerUnit: number;
  /* the first and the last time anything moves at, and how many of them a second takes; no times where nothing moves */
  readonly start: number;
  readonly end: number;
  readonly perSecond: number;
  readonly moves: boolean;
  /* places everything that moves as it is at a time */
  readonly at: (time: number) => void;
  /* the cameras of the scene, by the paths of their prims */
  readonly cameras: ReadonlyMap<string, Three.Camera>;
  /* what could not be shown, in words */
  readonly missed: readonly string[];
  /* done once every file the scene refers to was read */
  readonly loaded: Promise<void>;
}

const RADIANS = Math.PI / 180;
/* what marks where a camera is and which way it looks (down its own -Z): a small pyramid of lines, of a size of its own
   rather than as far as the camera sees, so that it does not count as what the scene is made of */
function cameraMark({ THREE }: ThreeKit): Three.LineSegments {
  const [w, h, d] = [0.24, 0.16, 0.45];
  const corners = [
    [-w, -h, -d],
    [w, -h, -d],
    [w, h, -d],
    [-w, h, -d],
  ] as const;
  const points: number[] = [];
  corners.forEach((corner, index) => {
    const next = corners[(index + 1) % 4] ?? corner;
    points.push(0, 0, 0, ...corner, ...corner, ...next);
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  return new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color: 0x8a8f98 }));
}
const DEEPEST = 8;
const folderOf = (path: string): string => (path.includes('/') ? path.slice(0, path.lastIndexOf('/') + 1) : '');
/* a path from a folder, with its . and .. taken in; undefined where it leads above the top */
function joined(folder: string, path: string): string | undefined {
  const parts: string[] = [];
  for (const part of `${folder}${path}`.split('/')) {
    if (part === '..') {
      if (!parts.length) {
        return undefined;
      }
      parts.pop();
    } else if (part && part !== '.') {
      parts.push(part);
    }
  }
  return parts.join('/');
}

/* a prim with what the variants it chooses add to it: what the prim writes itself wins */
function chosen(prim: UsdPrim): { properties: readonly UsdProperty[]; children: readonly UsdPrim[] } {
  if (!prim.variantSets.length) {
    return prim;
  }
  const picks = metaOf(prim.metadata, 'variants')?.value;
  const properties = [...prim.properties];
  const children = [...prim.children];
  for (const set of prim.variantSets) {
    const pick = isDictionary(picks) ? picks.dictionary[set.name] : undefined;
    const variant = set.variants.find(one => one.name === pick) ?? (pick === undefined ? set.variants[0] : undefined);
    for (const property of variant?.properties ?? []) {
      if (!properties.some(one => one.name === property.name && one.written === property.written)) {
        properties.push(property);
      }
    }
    for (const child of variant?.children ?? []) {
      if (!children.some(one => one.name === child.name)) {
        children.push(child);
      }
    }
  }
  return { properties, children };
}

class Builder {
  readonly cameras = new Map<string, Three.Camera>();
  readonly missed: string[] = [];
  readonly moving: Array<{ object: Three.Object3D; prim: UsdPrim }> = [];
  readonly waits: Array<Promise<void>> = [];
  times: number[] = [];
  private readonly textures = new Map<string, Promise<Three.Texture | undefined>>();

  constructor(
    private readonly kit: ThreeKit,
    private readonly files: Files,
    private readonly redraw: () => void,
  ) {}

  miss(what: string): void {
    if (this.missed.length < 20 && !this.missed.includes(what)) {
      this.missed.push(what);
    }
  }

  /* the prims of a layer, under a group; keyed: they are the document's own, and are marked with their paths */
  layer(
    layer: UsdLayer,
    folder: string,
    into: Three.Object3D,
    keyed: boolean,
    depth: number,
    seen: readonly string[],
  ): void {
    const own = new Set(layer.prims.map(prim => prim.name));
    for (const prim of layer.prims) {
      const made = this.prim(layer, prim, folder, keyed, depth, seen);
      if (made) {
        into.add(made);
      }
    }
    /* the sublayers bring the prims at the top that the layer does not write itself */
    for (const { asset } of assetsOf(metaOf(layer.metadata, 'subLayers')?.value)) {
      this.borrowed(asset, undefined, folder, into, depth, seen, name => !own.has(name));
    }
  }

  prim(
    layer: UsdLayer,
    prim: UsdPrim,
    folder: string,
    keyed: boolean,
    depth: number,
    seen: readonly string[],
  ): Three.Object3D | undefined {
    if (prim.specifier === 'class') {
      return undefined;
    }
    const { THREE } = this.kit;
    const { properties, children } = chosen(prim);
    const whole: UsdPrim = { ...prim, properties, children };
    const group = new THREE.Group();
    group.name = prim.name;
    if (keyed) {
      group.userData.key = prim.path;
    }
    this.place(group, whole, undefined);
    if (transformOf(whole).times.length) {
      this.moving.push({ object: group, prim: whole });
      this.times.push(...transformOf(whole).times);
    }
    const visibility = propertyOf(whole, 'visibility')?.value;
    const purpose = propertyOf(whole, 'purpose')?.value;
    group.visible =
      visibility !== 'invisible' && purpose !== 'guide' && metaOf(prim.metadata, 'active')?.value !== false;
    const kind = groupOf(prim.type);
    if (kind === 'geometry') {
      const shape = this.shape(layer, whole, folder);
      if (shape) {
        group.add(shape);
      }
    } else if (kind === 'light') {
      group.add(this.light(whole));
    } else if (kind === 'camera') {
      const camera = this.camera(whole);
      group.add(camera, cameraMark(this.kit));
      if (keyed) {
        this.cameras.set(prim.path, camera);
      }
    }
    /* what it refers to stands inside it, as one thing with it */
    for (const name of ['references', 'payload']) {
      for (const { asset, prim: named } of assetsOf(metaOf(prim.metadata, name)?.value)) {
        if (asset) {
          this.borrowed(asset, named, folder, group, depth, seen);
        }
      }
    }
    if (kind !== 'shading') {
      for (const child of children) {
        const made = this.prim(layer, child, folder, keyed, depth, seen);
        if (made) {
          group.add(made);
        }
      }
    }
    return group;
  }

  /* a file a prim or a layer refers to, read and put under a group once it is there */
  private borrowed(
    asset: string,
    named: string | undefined,
    folder: string,
    into: Three.Object3D,
    depth: number,
    seen: readonly string[],
    takes: (name: string) => boolean = ALL,
  ): void {
    if (leavesProject(asset)) {
      this.miss(`"${asset}" is outside the project`);
      return;
    }
    const path = joined(folder, relative(asset));
    if (path === undefined) {
      this.miss(`"${asset}" is above the folder of the scene`);
      return;
    }
    if (depth >= DEEPEST || seen.includes(path)) {
      this.miss(`"${asset}" refers back to a file that refers to it`);
      return;
    }
    const ending = /\.[A-Za-z0-9]+$/.exec(path)?.[0].toLowerCase() ?? '';
    if (ending === '.gltf' || ending === '.glb') {
      this.waits.push(
        loadGltf(this.kit, path, this.files).then(
          loaded => {
            loaded.scene.traverse(object => {
              delete object.userData.key;
            });
            into.add(loaded.scene);
            this.redraw();
          },
          () => {
            this.miss(`"${asset}" could not be read`);
          },
        ),
      );
    } else if (ending === '.usda') {
      this.waits.push(
        this.files.bytes(path).then(
          bytes => {
            const layer = readUsd(new TextDecoder().decode(bytes));
            const next = [...seen, path];
            if (named || takes === ALL) {
              const want = named ?? `/${asText(metaOf(layer.metadata, 'defaultPrim')?.value ?? layer.prims[0]?.name)}`;
              const prim = layer.byPath.get(want);
              if (!prim) {
                this.miss(`"${asset}" has no prim <${want}>`);
                return;
              }
              /* the prim it refers to gives what is under it and what it is, not where it stands */
              const made = this.prim(layer, { ...prim, specifier: 'def' }, folderOf(path), false, depth + 1, next);
              if (made) {
                made.position.set(0, 0, 0);
                made.rotation.set(0, 0, 0);
                made.scale.set(1, 1, 1);
                made.matrixAutoUpdate = true;
                into.add(made);
              }
            } else {
              const part: UsdLayer = { ...layer, prims: layer.prims.filter(prim => takes(prim.name)) };
              this.layer(part, folderOf(path), into, false, depth + 1, next);
            }
            this.redraw();
          },
          () => {
            this.miss(`"${asset}" could not be read`);
          },
        ),
      );
    } else {
      this.miss(`"${asset}" is no file that is shown here`);
    }
  }

  /* puts an object where its prim says, at a time where it moves */
  place(object: Three.Object3D, prim: UsdPrim, time: number | undefined): void {
    const { THREE } = this.kit;
    const { ops, simple } = transformOf(prim, time);
    if (simple) {
      object.matrixAutoUpdate = true;
      object.position.set(...simple.translate);
      /* USD turns about X first, then Y, then Z: the order three.js calls ZYX */
      object.rotation.set(simple.rotate[0] * RADIANS, simple.rotate[1] * RADIANS, simple.rotate[2] * RADIANS, 'ZYX');
      object.scale.set(...simple.scale);
      return;
    }
    const matrix = new THREE.Matrix4();
    for (const op of ops) {
      matrix.multiply(this.matrixOf(op));
    }
    object.matrixAutoUpdate = false;
    object.matrix.copy(matrix);
    object.matrix.decompose(object.position, object.quaternion, object.scale);
  }
  private matrixOf(op: XformOp): Three.Matrix4 {
    const { THREE } = this.kit;
    const matrix = new THREE.Matrix4();
    if (op.op === 'translate') {
      matrix.makeTranslation(...op.value);
    } else if (op.op === 'scale') {
      matrix.makeScale(...op.value);
    } else if (op.op === 'rotate') {
      const order = op.order
        .split('')
        .reverse()
        .join('')
        .padEnd(3, 'XYZ'.replace(new RegExp(`[${op.order}]`, 'g'), ''));
      matrix.makeRotationFromEuler(
        new THREE.Euler(
          op.value[0] * RADIANS,
          op.value[1] * RADIANS,
          op.value[2] * RADIANS,
          order.slice(0, 3) as Three.EulerOrder,
        ),
      );
    } else if (op.op === 'orient') {
      const [w, x, y, z] = op.value;
      matrix.makeRotationFromQuaternion(new THREE.Quaternion(x, y, z, w).normalize());
    } else {
      /* USD writes a matrix row by row for vectors that are rows, which is how three.js keeps one in memory */
      matrix.fromArray(op.value);
    }
    return op.inverse ? matrix.invert() : matrix;
  }

  /* ---- what a prim is ---- */

  private shape(layer: UsdLayer, prim: UsdPrim, folder: string): Three.Object3D | undefined {
    const { THREE } = this.kit;
    const number = (name: string, fallback: number): number => {
      const value = propertyOf(prim, name)?.value;
      return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
    };
    const axis = propertyOf(prim, 'axis')?.value;
    let geometry: Three.BufferGeometry | undefined;
    /* the shapes of three.js stand along Y, those of USD along Z unless they say otherwise */
    const along = (made: Three.BufferGeometry, fallback: string): Three.BufferGeometry => {
      const to = typeof axis === 'string' ? axis : fallback;
      if (to === 'X') {
        made.rotateZ(-Math.PI / 2);
      } else if (to === 'Z') {
        made.rotateX(Math.PI / 2);
      }
      return made;
    };
    switch (prim.type) {
      case 'Cube': {
        const size = number('size', 2);
        geometry = new THREE.BoxGeometry(size, size, size);
        break;
      }
      case 'Sphere':
        geometry = new THREE.SphereGeometry(number('radius', 1), 32, 16);
        break;
      case 'Cylinder':
        geometry = along(
          new THREE.CylinderGeometry(number('radius', 1), number('radius', 1), number('height', 2), 32),
          'Z',
        );
        break;
      case 'Cone':
        geometry = along(new THREE.ConeGeometry(number('radius', 1), number('height', 2), 32), 'Z');
        break;
      case 'Capsule':
        geometry = along(new THREE.CapsuleGeometry(number('radius', 0.5), number('height', 1), 8, 24), 'Z');
        break;
      case 'Plane': {
        const plane = new THREE.PlaneGeometry(number('width', 2), number('length', 2));
        const to = typeof axis === 'string' ? axis : 'Z';
        if (to === 'X') {
          plane.rotateY(Math.PI / 2);
        } else if (to === 'Y') {
          plane.rotateX(-Math.PI / 2);
        }
        geometry = plane;
        break;
      }
      case 'Mesh':
        geometry = this.mesh(prim);
        break;
      default:
        return undefined;
    }
    if (!geometry) {
      return undefined;
    }
    const mesh = new THREE.Mesh(geometry, this.material(layer, prim, folder));
    mesh.name = prim.name;
    return mesh;
  }

  private mesh(prim: UsdPrim): Three.BufferGeometry | undefined {
    const { THREE } = this.kit;
    const points = propertyOf(prim, 'points')?.value;
    const counts = numbersOf(propertyOf(prim, 'faceVertexCounts')?.value);
    const indices = numbersOf(propertyOf(prim, 'faceVertexIndices')?.value);
    if (!isNumbers(points) || points.width !== 3 || !counts || !indices) {
      return undefined;
    }
    const pointCount = points.numbers.length / 3;
    const st = propertyOf(prim, 'primvars:st')?.value;
    const uvs = isNumbers(st) && st.width === 2 ? st.numbers : undefined;
    /* texture coordinates that are said per corner of a face need a point of their own for each corner */
    const perCorner = !!uvs && uvs.length / 2 === indices.length && uvs.length / 2 !== pointCount;
    const positions: number[] = perCorner ? [] : [...points.numbers];
    const texture: number[] = perCorner ? [] : uvs && uvs.length / 2 === pointCount ? [...uvs] : [];
    const triangles: number[] = [];
    let corner = 0;
    for (const count of counts) {
      if (count >= 3 && corner + count <= indices.length) {
        const of = (at: number): number => {
          const index = indices[corner + at] ?? 0;
          if (!perCorner) {
            return index;
          }
          positions.push(
            points.numbers[index * 3] ?? 0,
            points.numbers[index * 3 + 1] ?? 0,
            points.numbers[index * 3 + 2] ?? 0,
          );
          texture.push(uvs?.[(corner + at) * 2] ?? 0, uvs?.[(corner + at) * 2 + 1] ?? 0);
          return positions.length / 3 - 1;
        };
        const first = of(0);
        let before = of(1);
        for (let at = 2; at < count; at++) {
          const next = of(at);
          triangles.push(first, before, next);
          before = next;
        }
      }
      corner += count;
    }
    if (triangles.some(index => index < 0 || index >= positions.length / 3)) {
      this.miss(`The mesh "${prim.name}" names points it does not have`);
      return undefined;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    if (texture.length) {
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(texture, 2));
    }
    geometry.setIndex(triangles);
    geometry.computeVertexNormals();
    return geometry;
  }

  /* how a prim looks: the material it is bound to, read as UsdPreviewSurface, else its display colour, else grey */
  private material(layer: UsdLayer, prim: UsdPrim, folder: string): Three.Material {
    const { THREE } = this.kit;
    const material = new THREE.MeshStandardMaterial({ color: 0xb4b8c0, roughness: 0.6, metalness: 0 });
    if (propertyOf(prim, 'doubleSided')?.value === true || prim.type === 'Plane' || prim.type === 'Mesh') {
      material.side = THREE.DoubleSide;
    }
    const shown = numbersOf(propertyOf(prim, 'primvars:displayColor')?.value);
    if (shown && shown.length >= 3) {
      material.color.setRGB(shown[0] ?? 0, shown[1] ?? 0, shown[2] ?? 0, THREE.SRGBColorSpace);
    }
    const opacity = numbersOf(propertyOf(prim, 'primvars:displayOpacity')?.value)?.[0];
    if (opacity !== undefined && opacity < 1) {
      material.transparent = true;
      material.opacity = opacity;
    }
    const bound = layer.byPath.get(propertyOf(prim, 'material:binding')?.targets?.[0] ?? '');
    const shader =
      bound &&
      [...bound.children].find(
        child => child.type === 'Shader' && propertyOf(child, 'info:id')?.value === 'UsdPreviewSurface',
      );
    if (!bound || !shader) {
      return material;
    }
    const input = (name: string): UsdProperty | undefined => propertyOf(shader, `inputs:${name}`);
    const amount = (name: string): number | undefined => {
      const value = input(name)?.value;
      return typeof value === 'number' ? value : undefined;
    };
    const diffuse = numbersOf(input('diffuseColor')?.value);
    if (diffuse?.length === 3) {
      material.color.setRGB(diffuse[0] ?? 0, diffuse[1] ?? 0, diffuse[2] ?? 0, THREE.SRGBColorSpace);
    }
    const emissive = numbersOf(input('emissiveColor')?.value);
    if (emissive?.length === 3) {
      material.emissive.setRGB(emissive[0] ?? 0, emissive[1] ?? 0, emissive[2] ?? 0, THREE.SRGBColorSpace);
    }
    material.metalness = amount('metallic') ?? 0;
    material.roughness = amount('roughness') ?? 0.5;
    const shows = amount('opacity');
    if (shows !== undefined && shows < 1) {
      material.transparent = true;
      material.opacity = shows;
    }
    /* a picture for its colour: the UsdUVTexture its diffuseColor is connected to */
    const from = input('diffuseColor')?.targets?.[0]?.split('.')[0];
    const file = assetsOf(propertyOf(layer.byPath.get(from ?? '') ?? shader, 'inputs:file')?.value)[0]?.asset;
    if (from && file && !leavesProject(file)) {
      const path = joined(folder, relative(file));
      if (path !== undefined) {
        void this.texture(path).then(texture => {
          if (texture) {
            material.map = texture;
            material.color.set(0xffffff);
            material.needsUpdate = true;
            this.redraw();
          } else {
            this.miss(`The picture "${file}" could not be read`);
          }
        });
      }
    }
    return material;
  }
  private texture(path: string): Promise<Three.Texture | undefined> {
    const { THREE } = this.kit;
    let taking = this.textures.get(path);
    if (!taking) {
      taking = this.files.bytes(path).then(
        async bytes => {
          const bitmap = await createImageBitmap(new Blob([bytes as BlobPart]), { imageOrientation: 'flipY' });
          const texture = new THREE.Texture(bitmap as unknown as HTMLImageElement);
          texture.colorSpace = THREE.SRGBColorSpace;
          texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
          texture.flipY = false;
          texture.needsUpdate = true;
          return texture;
        },
        () => undefined,
      );
      this.textures.set(path, taking);
      this.waits.push(taking.then(() => undefined));
    }
    return taking;
  }

  private light(prim: UsdPrim): Three.Object3D {
    const { THREE } = this.kit;
    const amount = (name: string, fallback: number): number => {
      const value = propertyOf(prim, `inputs:${name}`)?.value ?? propertyOf(prim, name)?.value;
      return typeof value === 'number' ? value : fallback;
    };
    const said = numbersOf(propertyOf(prim, 'inputs:color')?.value ?? propertyOf(prim, 'color')?.value);
    const colour = new THREE.Color(1, 1, 1);
    if (said?.length === 3) {
      colour.setRGB(said[0] ?? 1, said[1] ?? 1, said[2] ?? 1, THREE.SRGBColorSpace);
    }
    /* how bright USD says a light is has no one meaning across renderers: it is shown brighter or dimmer, within bounds */
    const bright = Math.min(8, Math.max(0, amount('intensity', 1) * Math.pow(2, amount('exposure', 0))));
    if (prim.type === 'DistantLight') {
      const light = new THREE.DirectionalLight(colour, Math.min(4, bright));
      /* a distant light shines along its own -Z */
      light.position.set(0, 0, 0);
      light.target.position.set(0, 0, -1);
      const group = new THREE.Group();
      group.add(light, light.target);
      return group;
    }
    if (prim.type === 'DomeLight') {
      return new THREE.AmbientLight(colour, Math.min(2, bright));
    }
    const light = new THREE.PointLight(colour, Math.min(200, bright * 10), 0, 2);
    const marker = new THREE.Mesh(
      new THREE.SphereGeometry(Math.max(0.03, Math.min(0.5, amount('radius', 0.1))), 12, 8),
      new THREE.MeshBasicMaterial({ color: colour }),
    );
    const group = new THREE.Group();
    group.add(light, marker);
    return group;
  }

  private camera(prim: UsdPrim): Three.PerspectiveCamera {
    const { THREE } = this.kit;
    const amount = (name: string, fallback: number): number => {
      const value = propertyOf(prim, name)?.value;
      return typeof value === 'number' && value > 0 ? value : fallback;
    };
    const focal = amount('focalLength', 50);
    const across = amount('horizontalAperture', 20.955);
    const down = amount('verticalAperture', 15.2908);
    const range = numbersOf(propertyOf(prim, 'clippingRange')?.value);
    const camera = new THREE.PerspectiveCamera(
      2 * Math.atan(down / (2 * focal)) * (180 / Math.PI),
      across / down,
      Math.max(0.001, range?.[0] ?? 0.1),
      Math.max(1, Math.min(range?.[1] ?? 1000, 100_000)),
    );
    camera.name = prim.name;
    return camera;
  }
}
/* what a reference takes of a file: the prim it names, or the file's default prim */
const ALL = (): boolean => true;

/** The objects of a layer. redraw is told whenever something arrived later: a model, a layer, a picture. */
export function stageOf(kit: ThreeKit, layer: UsdLayer, files: Files, redraw: () => void): Stage {
  const { THREE } = kit;
  const builder = new Builder(kit, files, redraw);
  const root = new THREE.Group();
  builder.layer(layer, '', root, true, 0, []);
  const said = (name: string): number | undefined => {
    const value = metaOf(layer.metadata, name)?.value;
    return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
  };
  const times = builder.times;
  const moves = times.length > 0;
  const start = said('startTimeCode') ?? (moves ? Math.min(...times) : 0);
  const end = said('endTimeCode') ?? (moves ? Math.max(...times) : 0);
  const meters = said('metersPerUnit');
  return {
    root,
    zUp: metaOf(layer.metadata, 'upAxis')?.value === 'Z',
    metersPerUnit: meters && meters > 0 ? meters : 1,
    start,
    end: Math.max(start, end),
    perSecond: said('timeCodesPerSecond') ?? said('framesPerSecond') ?? 24,
    moves,
    at: time => {
      for (const { object, prim } of builder.moving) {
        builder.place(object, prim, time);
      }
    },
    cameras: builder.cameras,
    missed: builder.missed,
    loaded: (async () => {
      /* a file that was read may refer to more files */
      for (let waited = 0; waited < builder.waits.length;) {
        const now = builder.waits.slice(waited);
        waited = builder.waits.length;
        await Promise.all(now);
      }
    })(),
  };
}
export { animated, valueAt, textsOf };
