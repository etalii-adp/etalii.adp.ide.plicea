/* The types of tool-package.mjs, for the tests that make packages with it (test/unit/tool-versions.test.ts). */
import type { ToolWork } from '../src/core/platform/service/tool-work';

export function packageTool(
  folder: string,
  version: string,
  out: string,
  options?: {
    plicea?: string;
    metafiles?: object[];
    npm?: boolean;
    sides?: ReadonlyArray<'client' | 'service' | 'serve'>;
  },
): Promise<string>;
/* the work of a tool beside the service, from its folder, for the thread of a test */
export function workOf(folder: string): Promise<ToolWork>;
/* what code bundled with the lent modules left as imports takes of each of them, by module (test/unit/packages.test.ts) */
export function takenIn(code: string): Record<string, string[]>;
