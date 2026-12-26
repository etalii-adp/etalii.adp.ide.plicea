/* The types of small.mjs, for the test that holds every tool's pictures to their small ones (test/unit/tool-discovery.test.ts). */
export const SMALL_WIDTH: number;
export function smallOf(picture: string): string;
export function toolPictures(folder?: string): string[];
export function writeSmall(pictures?: string[], all?: boolean): Promise<number>;
