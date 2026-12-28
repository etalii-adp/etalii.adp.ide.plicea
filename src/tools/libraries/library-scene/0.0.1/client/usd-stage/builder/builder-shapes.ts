/* Builds the shapes, materials and textures of a USD stage. */
import type { Three, ThreeKit } from '../../three';
import {
  type UsdLayer,
  type UsdPrim,
  type UsdProperty,
  assetsOf,
  isNumbers,
  numbersOf,
  propertyOf,
} from '../../../usd/read';
import type { Files } from '../../gltf-stage';
import { type XformOp, transformOf } from '../../../usd/xform';
import { RADIANS, joined } from '../chosen';
import { leavesProject, relative } from '../../../usd/findings';

/** Builds the shapes, materials and textures of a USD stage. */
export abstract class ShapeBuilder {
  readonly cameras = new Map<string, Three.Camera>();
  readonly missed: string[] = [];
  readonly moving: Array<{ object: Three.Object3D; prim: UsdPrim }> = [];
  readonly waits: Array<Promise<void>> = [];
  times: number[] = [];
  private readonly textures = new Map<string, Promise<Three.Texture | undefined>>();
  protected readonly kit: ThreeKit;
  protected readonly files: Files;
  protected readonly redraw: () => void;
  constructor(kit: ThreeKit, files: Files, redraw: () => void) {
    this.kit = kit;
    this.files = files;
    this.redraw = redraw;
  }
  miss(what: string): void {
    if (this.missed.length < 20 && !this.missed.includes(what)) {
      this.missed.push(what);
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

  protected shape(layer: UsdLayer, prim: UsdPrim, folder: string): Three.Object3D | undefined {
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
          texture.push(uvs[(corner + at) * 2] ?? 0, uvs[(corner + at) * 2 + 1] ?? 0);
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
          const texture = new THREE.Texture(bitmap);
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
}
