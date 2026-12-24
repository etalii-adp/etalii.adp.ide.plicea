/* The remotes of a repository (spec 106): adding, renaming, pointing elsewhere and removing one, each one start of
   git, and what a page is told of them. An address holds no credential: run.ts refuses one with a password or a
   token in it, and git keeps credentials elsewhere. */
import type { MessageInitShape } from '@bufbuild/protobuf';
import { RefKind, type GitRemoteSchema } from '../../storage/gen/adp/storage/v1/git_pb';
import { changing } from './run';
import type { RootRead } from './status';
import { git } from './answers';

/* Adds a remote to a repository. */
export function addRemote(repository: string, name: string, address: string): Promise<void> {
  return changing(repository, async () => {
    await git().remoteAdd(repository, name, address);
  });
}

/* Renames a remote of a repository. */
export function renameRemote(repository: string, from: string, to: string): Promise<void> {
  return changing(repository, async () => {
    await git().remoteRename(repository, from, to);
  });
}

/* Sets the address of a remote of a repository. */
export function setRemoteAddress(repository: string, name: string, address: string): Promise<void> {
  return changing(repository, async () => {
    await git().remoteSetUrl(repository, name, address);
  });
}

/* Removes a remote of a repository. */
export function removeRemote(repository: string, name: string): Promise<void> {
  return changing(repository, async () => {
    await git().remoteRemove(repository, name);
  });
}

export type GitRemoteInit = MessageInitShape<typeof GitRemoteSchema>;

/* the remotes of a read as a page is told them, each with the branches that follow a branch of it */
export function remotesOf(state: Pick<RootRead, 'remotes' | 'refs'>): GitRemoteInit[] {
  return state.remotes.map(remote => ({
    name: remote.name,
    address: remote.address,
    pushAddress: remote.pushAddress,
    followedBy: state.refs
      .filter(ref => ref.kind === RefKind.LOCAL && ref.upstream.startsWith(`${remote.name}/`))
      .map(ref => ref.name),
  }));
}
