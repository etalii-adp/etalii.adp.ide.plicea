export function readText(path: string): Promise<string>;
export function readTextNow(path: string): string;
export function readBytesNow(path: string): Buffer;
export function writeText(path: string, text: string | Uint8Array): Promise<void>;
export function writeTextNow(path: string, text: string): void;
