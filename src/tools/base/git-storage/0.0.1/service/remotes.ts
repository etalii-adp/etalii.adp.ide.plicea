/* The remotes of the project's own repository, as the program answers it (spec 106, FR-013 to FR-019): adding,
   renaming, pointing elsewhere and removing one. A linked repository is read-only, and refused. */
import { Refused } from '../../../../ide/ide-hierarchy/0.0.1/service/public';
import { Git } from '../../../../../core/storage/gen/adp/storage/v1/git_pb';
import {
  addRemote,
  removeRemote,
  renameRemote,
  setRemoteAddress,
  pushCredentials,
} from '../../../../ide/ide-git/0.0.1/service/public';
import type { GitContext } from './steps/steps';
import { inTurn, type Call, type Opened } from './host';

export const named = (name: string): string => {
  const trimmed = name.trim();
  if (!trimmed) {
    throw new Refused('invalid', 'A remote needs a name.');
  }
  return trimmed;
};
export const addressed = (address: string): string => {
  const trimmed = address.trim();
  if (!trimmed) {
    throw new Refused('invalid', 'A remote needs an address.');
  }
  return trimmed;
};

/* Has the server answer the calls of git about remotes: add, rename, readdress and remove them, and fetch. */
export function serveRemotes(context: GitContext): void {
  const { server, project, own, now, byGit, tell } = context;
  /* does what git is asked for in the project's turn, and tells every window what git says after it */
  const change = async (
    request: { projectId: string; root: string },
    call: Call,
    does: (opened: Opened) => Promise<void>,
    message: string,
  ): Promise<{ message: string }> => {
    const opened = await project(request, call);
    await own(opened, request.root);
    return inTurn(opened, async () => {
      await now(opened);
      await byGit(() => does(opened));
      await opened.git.settled();
      await tell(opened, call);
      return { message };
    });
  };
  server.on(Git.method.addRemote, (request, call) => {
    const [name, address] = [named(request.name), addressed(request.address)];
    return change(request, call, opened => addRemote(opened.git.repository, name, address), `Added remote ${name}`);
  });
  server.on(Git.method.renameRemote, (request, call) => {
    const [from, to] = [named(request.from), named(request.to)];
    return change(request, call, opened => renameRemote(opened.git.repository, from, to), `Renamed ${from} to ${to}`);
  });
  server.on(Git.method.setRemoteAddress, (request, call) => {
    const [name, address] = [named(request.name), addressed(request.address)];
    return change(
      request,
      call,
      opened => setRemoteAddress(opened.git.repository, name, address),
      `${name} now goes to ${address}`,
    );
  });
  server.on(Git.method.removeRemote, (request, call) => {
    const name = named(request.name);
    return change(request, call, opened => removeRemote(opened.git.repository, name), `Removed remote ${name}`);
  });
  /* the program keeps no credential: git's own helper does */
  server.on(Git.method.forgetCredentials, async () => {
    /* the online version forgets the tokens this browser remembers; the program keeps none of its own */
    const kept = pushCredentials();
    if (!kept) {
      return { message: 'This computer keeps no credentials of its own.' };
    }
    await kept.forgetAll();
    return { message: 'This browser forgot the tokens it remembered.' };
  });
}
