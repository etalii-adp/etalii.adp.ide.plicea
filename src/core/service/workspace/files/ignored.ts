/* Which files of a project git ignores: what a build writes, and what a person keeps for themselves. The checks of a folder
   leave them out (folder-checks.ts), and a collaboration keeps them from its guests (stores/content.ts). */
import { git } from '../../../git/program/answers';
import type { DiskProject } from '../project';

/** Those of some paths of a project that git ignores, asked of the repository each is in; none where there is no git. */
export async function ignoredOf(
  disk: Pick<DiskProject, 'repositoryAt'>,
  paths: readonly string[],
): Promise<ReadonlySet<string>> {
  const byRepository = new Map<string, Map<string, string>>();
  for (const path of paths) {
    const { repository, at } = disk.repositoryAt(path);
    const asked = byRepository.get(repository) ?? new Map<string, string>();
    byRepository.set(repository, asked.set(at, path));
  }
  const out = new Set<string>();
  for (const [repository, asked] of byRepository) {
    const said = await git()
      .checkIgnore(repository, [...asked.keys()])
      .catch((): string[] => []);
    for (const at of said) {
      const path = asked.get(at);
      if (path !== undefined) {
        out.add(path);
      }
    }
  }
  return out;
}
