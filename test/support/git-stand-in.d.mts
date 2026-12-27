/* what git-stand-in.mjs gives a test that is written in TypeScript */
export const REPOSITORY_PATH: string;
export interface GitStandIn {
  url: string;
  bare: string;
  requests: Array<{ method: string; path: string; headers: Record<string, string | string[] | undefined> }>;
  block: (on: boolean) => void;
  update: () => void;
  close: () => Promise<void>;
}
export function startGitStandIn(from: string): Promise<GitStandIn>;
export interface HostingStandIn {
  url: string;
  bare: string;
  requests: Array<{ method: string; path: string; headers: Record<string, string | string[] | undefined> }>;
  close: () => Promise<void>;
}
export function startHostingStandIn(options: { path: string; token: string; branch?: string }): Promise<HostingStandIn>;
