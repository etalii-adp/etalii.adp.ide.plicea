/* The cube opened up into its net: the front stays, and each other face hangs on the edge it shares with the face it
   unfolds from. The stickers of layers that turn slide over it to where they come to lie. */
import { nth } from '../../../../../core/platform/present';
import type { Three, ThreeKit } from '../../../../libraries/library-scene/0.0.1/client/public';
import type { Cube } from '../model/cube';
import { lies, MIDDLES, sliding } from '../model/slides';
import { STICKERS } from './colours';
import type { Moving } from './player';
import { stickerShape } from './shapes';

type Lib = ThreeKit['THREE'];
const QUARTER = Math.PI / 2;
const LOW = 0.005;

export class NetView {
  readonly group: Three.Group;
  private readonly THREE: Lib;
  private readonly plastic: () => Three.MeshPhysicalMaterial;
  private readonly stickers: Array<{ mesh: Three.Mesh; material: Three.MeshPhysicalMaterial }> = [];
  private readonly hinges: Array<{ hinge: Three.Group; about: readonly [number, number] }> = [];

  constructor(THREE: Lib, plastic: () => Three.MeshPhysicalMaterial) {
    this.THREE = THREE;
    this.plastic = plastic;
    this.group = new THREE.Group();
    const shape = stickerShape(THREE);
    const front = this.face(2, shape);
    this.group.add(front);
    this.hang(this.face(0, shape), front, 0, 1);
    this.hang(this.face(3, shape), front, 0, -1);
    this.hang(this.face(4, shape), front, -1, 0);
    const right = this.face(1, shape);
    this.hang(right, front, 1, 0);
    this.hang(this.face(5, shape), right, 1, 0);
    this.group.visible = false;
  }

  /** Shows the cube so far opened, 0 to 1, with the layers that turn on their way. */
  place(cube: Cube, open: number, moving: Moving | undefined): void {
    const slides = moving && sliding(moving.axis, moving.layers, moving.angle);
    this.stickers.forEach(({ mesh, material }, index) => {
      const [x, y] = lies(index);
      const [left, up] = nth(MIDDLES, Math.floor(index / 9));
      const now = slides?.get(index) ?? { x, y, turn: 0, lift: 0 };
      mesh.position.set(now.x - left, now.y - up, LOW + now.lift);
      mesh.rotation.z = now.turn;
      material.color.set(STICKERS[nth(cube, index)] ?? '#777');
    });
    for (const { hinge, about } of this.hinges) {
      hinge.rotation.set(-about[1] * (1 - open) * QUARTER, about[0] * (1 - open) * QUARTER, 0);
    }
    /* open it lies wider than it is high, so its middle is further to the right */
    this.group.position.set(-1.5 * open, 0, 1.5 * (1 - open));
  }

  /** The mesh of the sticker of a place. */
  meshOf(sticker: number): Three.Mesh {
    return nth(this.stickers, sticker).mesh;
  }

  private face(at: number, shape: Three.BufferGeometry): Three.Group {
    const { THREE } = this;
    const group = new THREE.Group();
    group.add(new THREE.Mesh(new THREE.PlaneGeometry(2.98, 2.98), new THREE.MeshStandardMaterial({ color: 0x141518, roughness: 0.6, side: THREE.DoubleSide })));
    for (let one = 0; one < 9; one++) {
      const material = this.plastic();
      const mesh = new THREE.Mesh(shape, material);
      group.add(mesh);
      this.stickers[at * 9 + one] = { mesh, material };
    }
    return group;
  }
  private hang(face: Three.Group, on: Three.Object3D, x: number, y: number): void {
    const hinge = new this.THREE.Group();
    hinge.position.set(x * 1.5, y * 1.5, 0);
    face.position.set(x * 1.5, y * 1.5, 0);
    hinge.add(face);
    on.add(hinge);
    this.hinges.push({ hinge, about: [x, y] });
  }
}
