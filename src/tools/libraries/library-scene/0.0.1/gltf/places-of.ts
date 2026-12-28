/* Where in the text of a glTF model each of its values stands. */
import type { Json } from './read';

export interface GltfFinding {
  readonly severity: 'error' | 'warning';
  readonly message: string;
  /* where in the JSON it is: /nodes/3/mesh, or '' for the asset */
  readonly pointer: string;
  readonly line?: number;
  readonly column?: number;
  /* the key of what it is about, as nodes/3, where it is about one thing */
  readonly key?: string;
}
export interface GltfBeside {
  readonly has: (path: string) => Promise<boolean>;
}
export const MOST = 100;
/* the extensions the viewport shows, and those it needs a decoder for that it has none of */
export const SHOWN: ReadonlySet<string> = new Set([
  'KHR_lights_punctual',
  'KHR_materials_anisotropy',
  'KHR_materials_clearcoat',
  'KHR_materials_dispersion',
  'KHR_materials_emissive_strength',
  'KHR_materials_ior',
  'KHR_materials_iridescence',
  'KHR_materials_sheen',
  'KHR_materials_specular',
  'KHR_materials_transmission',
  'KHR_materials_unlit',
  'KHR_materials_volume',
  'KHR_materials_bump',
  'KHR_mesh_quantization',
  'KHR_texture_transform',
  'KHR_animation_pointer',
  'EXT_texture_webp',
  'EXT_texture_avif',
  'EXT_mesh_gpu_instancing',
  /* kept and listed, and shown as what the file says without them */
  'KHR_materials_variants',
  'KHR_xmp_json_ld',
  'KHR_interactivity',
  'KHR_node_visibility',
  'KHR_node_selectability',
  'KHR_node_hoverability',
  'KHR_physics_rigid_bodies',
  'KHR_collision_shapes',
  'KHR_implicit_shapes',
]);
export const NEEDS_DECODER: ReadonlySet<string> = new Set([
  'KHR_draco_mesh_compression',
  'EXT_meshopt_compression',
  'KHR_texture_basisu',
]);

/* the place in a text each member and entry of its JSON is written at, by its pointer; null where it is no JSON */
export function placesOf(text: string): Map<string, number> | null {
  const places = new Map<string, number>();
  let at = 0;
  const blanks = (): void => {
    while (at < text.length && ' \t\r\n'.includes(text[at] ?? '')) {
      at++;
    }
  };
  const string = (): string => {
    const from = at;
    at++;
    while (at < text.length && text[at] !== '"') {
      at += text[at] === '\\' ? 2 : 1;
    }
    at++;
    try {
      return JSON.parse(text.slice(from, at)) as string;
    } catch {
      throw new Error('text');
    }
  };
  const value = (pointer: string): void => {
    blanks();
    if (places.size < 400_000) {
      places.set(pointer, at);
    }
    const char = text[at];
    if (char === '{') {
      at++;
      for (;;) {
        blanks();
        if (text[at] === '}') {
          at++;
          return;
        }
        if (text[at] !== '"') {
          throw new Error('member');
        }
        const name = string();
        blanks();
        if (text[at] !== ':') {
          throw new Error('colon');
        }
        at++;
        value(`${pointer}/${name}`);
        blanks();
        if (text[at] === ',') {
          at++;
        } else if (text[at] !== '}') {
          throw new Error('comma');
        }
      }
    } else if (char === '[') {
      at++;
      for (let index = 0; ; index++) {
        blanks();
        if (text[at] === ']') {
          at++;
          return;
        }
        value(`${pointer}/${index}`);
        blanks();
        if (text[at] === ',') {
          at++;
        } else if (text[at] !== ']') {
          throw new Error('comma');
        }
      }
    } else if (char === '"') {
      string();
    } else {
      const from = at;
      while (at < text.length && !',]} \t\r\n'.includes(text[at] ?? '')) {
        at++;
      }
      if (at === from) {
        throw new Error('value');
      }
    }
  };
  try {
    value('');
    return places;
  } catch {
    return null;
  }
}

export type Say = (severity: 'error' | 'warning', message: string, pointer: string, key?: string) => void;
export const isIndex = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0;
export const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
export const numbers = (value: unknown, count: number): boolean =>
  Array.isArray(value) && value.length === count && value.every(isNumber);
export const list = (value: unknown): Json[] => (Array.isArray(value) ? (value as Json[]) : []);

export type Unplaced = Omit<GltfFinding, 'line' | 'column'>;
