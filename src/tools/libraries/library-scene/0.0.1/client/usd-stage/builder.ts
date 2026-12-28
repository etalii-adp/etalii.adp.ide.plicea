/* Builds what the browser draws of a USD scene: its shapes, its materials and its movement. */
import type { Three } from '../three';
import { type UsdLayer, type UsdPrim, assetsOf, metaOf, numbersOf, propertyOf } from '../../usd/read';
import { loadGltf } from '../gltf-stage';
import { ALL, DEEPEST, cameraMark, chosen, folderOf, joined } from './chosen';
import { transformOf } from '../../usd/xform';
import { groupOf } from '../../usd/schema';
import { leavesProject, relative } from '../../usd/findings';
import { readUsd } from '../../usd/read-usd';
import { asText } from '../../../../../../core/platform/texts/as-text';
import { ShapeBuilder } from './builder/builder-shapes';

/* Builds the objects of a scene from its prims. */
export class Builder extends ShapeBuilder {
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
