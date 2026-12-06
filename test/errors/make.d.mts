/* what make.mjs gives a test that is written in TypeScript */
export interface Fault {
  code: string;
  level: string;
  files: Record<string, string | Uint8Array>;
  touches: string[];
  rows: string[];
  asText: boolean;
  says: string;
  repair: Record<string, string | Uint8Array | null>;
}
export const FAULTS: Fault[];
export const SOUND: Record<string, string>;
export const FINE: { path: string; itemId: string; name: string };
export function writeInto(folder: string, files: Record<string, string | Uint8Array | null>): Promise<void>;
export function make(folder: string): Promise<void>;
export function repair(folder: string, fault: Fault): Promise<void>;
