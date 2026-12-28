/* The shapes the cube is drawn with, on the three.js that Plicea's scene library lends. */
import type { Three, ThreeKit } from '../../../../libraries/library-scene/0.0.1/client/public';

type Lib = ThreeKit['THREE'];
/* a square with round corners, around the middle */
function square(THREE: Lib, half: number, round: number): Three.Shape {
  const shape = new THREE.Shape();
  shape.moveTo(-half + round, -half);
  shape.lineTo(half - round, -half);
  shape.quadraticCurveTo(half, -half, half, -half + round);
  shape.lineTo(half, half - round);
  shape.quadraticCurveTo(half, half, half - round, half);
  shape.lineTo(-half + round, half);
  shape.quadraticCurveTo(-half, half, -half, half - round);
  shape.lineTo(-half, -half + round);
  shape.quadraticCurveTo(-half, -half, -half + round, -half);
  return shape;
}
/** The body of a piece: a cube with round edges. */
export function bodyShape(THREE: Lib): Three.ExtrudeGeometry {
  const bevel = 0.07;
  const shape = new THREE.ExtrudeGeometry(square(THREE, 0.488 - bevel, 0.05), {
    depth: 0.976 - 2 * bevel,
    bevelEnabled: true,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 5,
    curveSegments: 8,
  });
  shape.translate(0, 0, -(0.976 - 2 * bevel) / 2);
  return shape;
}
/** A sticker, flat on a face that looks along z. */
export function stickerShape(THREE: Lib): Three.ExtrudeGeometry {
  return new THREE.ExtrudeGeometry(square(THREE, 0.385, 0.11), {
    depth: 0.012,
    bevelEnabled: true,
    bevelSize: 0.022,
    bevelThickness: 0.014,
    bevelSegments: 2,
    curveSegments: 6,
  });
}
/** The room that is mirrored in the plastic: dark, with a few lamps. */
export function roomOf(THREE: Lib, renderer: Three.WebGLRenderer): Three.Texture {
  const room = new THREE.Scene();
  room.background = new THREE.Color(0x22252c);
  const lamp = (x: number, y: number, z: number, w: number, h: number, bright: number): void => {
    const one = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(bright, bright, bright * 1.04), side: THREE.DoubleSide }),
    );
    one.position.set(x, y, z);
    one.lookAt(0, 0, 0);
    room.add(one);
  };
  lamp(0, 9, 2, 9, 5, 5);
  lamp(8, 4, 5, 3, 8, 3);
  lamp(-8, 3, 4, 3, 8, 1.8);
  lamp(0, 2, -9, 12, 3, 1.6);
  const maker = new THREE.PMREMGenerator(renderer);
  const { texture } = maker.fromScene(room, 0.03);
  maker.dispose();
  return texture;
}
/** The soft shadow under the cube. */
export function shadowOf(THREE: Lib): Three.Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const pen = canvas.getContext('2d');
  if (pen) {
    const fade = pen.createRadialGradient(128, 128, 20, 128, 128, 128);
    fade.addColorStop(0, 'rgba(0,0,0,0.55)');
    fade.addColorStop(0.45, 'rgba(0,0,0,0.28)');
    fade.addColorStop(1, 'rgba(0,0,0,0)');
    pen.fillStyle = fade;
    pen.fillRect(0, 0, 256, 256);
  }
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(7, 7),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = -2.15;
  return mesh;
}
