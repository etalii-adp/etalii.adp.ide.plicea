/* Reads what Git answers of its state, its branches and its remotes. */
import { ChangeState, RefKind } from '../../../storage/gen/adp/storage/v1/git_pb';
import type { StatusRead } from '../../port';
import type { RefRead, RemoteRead } from '../../../platform/git-state';
import { leading, nth } from '../../../platform/present';

/* ---- what git wrote, read ---------------------------------------------------------------------------------------- */

/* The state of one entry of `status --porcelain=v2`, by its two letters: what is staged, then what is in the folder. A
   file that is gone is deleted whatever was staged of it; one that git was told of and has no commit of is added. */
function stateOf(xy: string): ChangeState {
  if (xy.includes('D')) {
    return ChangeState.DELETED;
  }
  if (xy.includes('A')) {
    return ChangeState.ADDED;
  }
  if (xy.includes('R') || xy.includes('C')) {
    return ChangeState.RENAMED;
  }
  return ChangeState.MODIFIED;
}
/* reads `status --porcelain=v2 -z --branch`: its headers, and an entry for every file, each ended by a NUL */
export function parseStatus(out: string): StatusRead {
  const read: StatusRead = { head: '', branch: '', upstream: '', ahead: 0, behind: 0, changed: [] };
  const parts = out.split('\0');
  for (let at = 0; at < parts.length; at++) {
    const part = nth(parts, at);
    if (part.startsWith('# branch.oid ')) {
      read.head = part.slice(13) === '(initial)' ? '' : part.slice(13);
    } else if (part.startsWith('# branch.head ')) {
      read.branch = part.slice(14) === '(detached)' ? '' : part.slice(14);
    } else if (part.startsWith('# branch.upstream ')) {
      read.upstream = part.slice(18);
    } else if (part.startsWith('# branch.ab ')) {
      const [, ahead, behind] = /^\+(\d+) -(\d+)$/.exec(part.slice(12)) ?? [];
      read.ahead = Number(ahead) || 0;
      read.behind = Number(behind) || 0;
    } else if (part.startsWith('? ')) {
      read.changed.push({ path: part.slice(2), state: ChangeState.UNVERSIONED });
    } else if (part.startsWith('1 ')) {
      /* 1 XY sub mH mI mW hH hI path: the path is what follows the eighth space, and may hold spaces itself */
      const fields = part.split(' ');
      read.changed.push({ path: fields.slice(8).join(' '), state: stateOf(nth(fields, 1)) });
    } else if (part.startsWith('2 ')) {
      /* 2 XY sub mH mI mW hH hI Xscore path, and where it was as the next part */
      const fields = part.split(' ');
      read.changed.push({ path: fields.slice(9).join(' '), state: ChangeState.RENAMED, previous: nth(parts, ++at) });
    } else if (part.startsWith('u ')) {
      /* u XY sub m1 m2 m3 mW h1 h2 h3 path */
      read.changed.push({ path: part.split(' ').slice(10).join(' '), state: ChangeState.CONFLICTED });
    }
  }
  return read;
}

const KINDS: Array<[prefix: string, kind: RefKind]> = [
  ['refs/heads/', RefKind.LOCAL],
  ['refs/remotes/', RefKind.REMOTE],
  ['refs/tags/', RefKind.TAG],
];
/* reads `for-each-ref` in the format of the table: a line for each branch and tag */
export function parseRefs(out: string): RefRead[] {
  const refs: RefRead[] = [];
  for (const line of out.split('\n')) {
    const [name = '', object, short = '', peeled, upstream = '', track = ''] = line.split('\0');
    const found = KINDS.find(([prefix]) => name.startsWith(prefix));
    if (!found || !object) {
      continue;
    }
    const named = name.slice(found[0].length);
    /* the branch a remote has checked out is no branch of its own */
    if (found[1] === RefKind.REMOTE && (named.endsWith('/HEAD') || !named.includes('/'))) {
      continue;
    }
    /* a tag with a message names its commit */
    const full = peeled || object;
    refs.push({
      name: named,
      label: found[1] === RefKind.REMOTE ? named.slice(named.indexOf('/') + 1) : named,
      kind: found[1],
      hash: full.slice(0, short.length),
      full,
      upstream: found[1] === RefKind.LOCAL ? upstream : '',
      ahead: Number(/ahead (\d+)/.exec(track)?.[1] ?? 0),
      behind: Number(/behind (\d+)/.exec(track)?.[1] ?? 0),
    });
  }
  return refs;
}

/* reads `remote -v`: a line for the fetch address and one for the push address of each remote */
export function parseRemotes(out: string): RemoteRead[] {
  const remotes = new Map<string, RemoteRead>();
  for (const line of out.split('\n')) {
    const found = /^(\S+)\t(.*) \((fetch|push)\)$/.exec(line);
    if (!found) {
      continue;
    }
    const [, name, address, which] = leading(found, 4);
    const remote = remotes.get(name) ?? { name, address: '', pushAddress: '' };
    if (which === 'fetch') {
      remote.address = address;
    } else {
      remote.pushAddress = address;
    }
    remotes.set(name, remote);
  }
  return [...remotes.values()].map(remote => ({
    ...remote,
    pushAddress: remote.pushAddress === remote.address ? '' : remote.pushAddress,
  }));
}
