/* The shelf's document: a patch of the changes of some files in git's unified form, and that patch applied again,
   merged three ways with what changed meanwhile. */
import git from 'isomorphic-git';
import { hunks } from '../diff/patch';
import { merged as merge3 } from '../diff/three-way';
import { encoder, decoder, asBuffer } from './file-system';
import { indexOf, writeConflict, type Entry } from './index-file';
import { filesOf, refuse, ZERO, short, mode, type Leaf, type Answering } from './repository';
import type { Repository } from './repository/repository-class';
import type { Work } from './work';
import { textOrder } from '../../platform/texts/order';
import { nth } from '../../platform/present';

/** The text a patch of one file makes of the text it was made from. */
export function applyHunks(base: string, part: string): string {
  const lines = base === '' ? [] : base.replace(/\n$/, '').split('\n');
  const endedBefore = base === '' || base.endsWith('\n');
  const out: string[] = [];
  let at2 = 0;
  let ended = endedBefore;
  const body = part.split('\n');
  let n = 0;
  while (n < body.length) {
    const header = /^@@ -(\d+)(?:,(\d+))? \+\d+(?:,\d+)? @@/.exec(nth(body, n));
    n++;
    if (!header) {
      continue;
    }
    const start = Number(header[1]) - (header[2] === '0' ? 0 : 1);
    while (at2 < start) {
      out.push(nth(lines, at2++));
    }
    for (; n < body.length && !nth(body, n).startsWith('@@') && !nth(body, n).startsWith('diff --git '); n++) {
      const line = nth(body, n);
      if (line.startsWith(' ')) {
        out.push(line.slice(1));
        at2++;
      } else if (line.startsWith('-')) {
        at2++;
      } else if (line.startsWith('+')) {
        out.push(line.slice(1));
      } else if (line.startsWith('\\')) {
        /* which side lost its line break is the line before */
        if (nth(body, n - 1).startsWith('-')) {
          ended = true;
        } else {
          ended = false;
        }
      }
    }
  }
  while (at2 < lines.length) {
    out.push(nth(lines, at2++));
  }
  if (!out.length) {
    return '';
  }
  return out.join('\n') + (ended ? '\n' : '');
}

/* How the browser's git answers the shelf: changes put aside as patches, and taken back. */
export function shelf(r: Repository, w: Work): Answering {
  const { fs, at, commitOf, headOf, worktreeMode, contentOf, hashOf } = r;
  const { indexTree, exists, removeFile } = w;

  /* `apply --3way <file>` of a patch the browser's git made itself (`patch`): a file that is as the patch found it becomes what
     the patch made of it; one that changed meanwhile is merged with it, three ways, with a conflict where both changed
     the same lines */
  const applyPatch = async (dir: string, file: string): Promise<void> => {
    const text = (await fs.promises.readFile(file, 'utf8')) as string;
    const parts = text.split(/^(?=diff --git )/m).filter(part => part.startsWith('diff --git '));
    const conflicts: string[] = [];
    /* as `--3way` does: the files must be as the index has them */
    const staged = new Map(
      (await indexOf(fs, `${dir}/.git`)).filter(entry => entry.stage === 0).map(entry => [entry.path, entry]),
    );
    for (const part of parts) {
      const path = /^diff --git a\/(.*) b\//.exec(part)?.[1] as string;
      const entry = staged.get(path);
      const there = await exists(dir, path);
      const created = /^new file mode/m.test(part);
      if (!entry && !created) {
        return refuse(`error: ${path}: does not exist in index`, 1);
      }
      if (entry ? !there || (await hashOf(dir, path)) !== entry.oid : there) {
        return refuse(`error: ${path}: ${entry ? 'does not match index' : 'already exists in working directory'}`, 1);
      }
    }
    for (const part of parts) {
      const path = /^diff --git a\/(.*) b\//.exec(part)?.[1] as string;
      const [, from = '0', to = '0'] = /^index ([0-9a-f]+)\.\.([0-9a-f]+)/m.exec(part) ?? [];
      const newMode = /^new file mode (\d+)/m.exec(part)?.[1] ?? /^new mode (\d+)/m.exec(part)?.[1];
      const base = /^0+$/.test(from)
        ? ''
        : decoder.decode(
            (await git.readBlob({ ...at(dir), oid: await git.expandOid({ ...at(dir), oid: from }) })).blob,
          );
      const wanted = applyHunks(base, part);
      const there = await exists(dir, path);
      const now2 = there ? decoder.decode(await contentOf(dir, path)) : '';
      if (/^0+$/.test(to)) {
        if (there && now2 !== base) {
          conflicts.push(path);
        } else {
          await removeFile(dir, path);
          if ((await indexTree(dir)).has(path)) {
            await git.remove({ ...at(dir), filepath: path });
          }
        }
        continue;
      }
      let result = wanted;
      let conflicted = false;
      if (there && now2 !== base && now2 !== wanted) {
        const merged = merge3(base, now2, wanted);
        result = merged.text;
        conflicted = merged.conflicted;
      }
      await fs.promises.mkdir(`${dir}/${path}`.slice(0, `${dir}/${path}`.lastIndexOf('/')), { recursive: true });
      await fs.promises.writeFile(`${dir}/${path}`, result);
      if (newMode === '100755') {
        await fs.promises.chmod?.(`${dir}/${path}`, 0o700);
      }
      if (!conflicted) {
        await git.add({ ...at(dir), filepath: path });
      } else {
        conflicts.push(path);
        const entry = staged.get(path) as Entry;
        const theirs = await git.writeBlob({ ...at(dir), blob: encoder.encode(wanted) });
        const base = await git.expandOid({ ...at(dir), oid: from });
        await writeConflict(fs, `${dir}/.git`, path, entry.mode, [
          [1, base],
          [2, entry.oid],
          [3, theirs],
        ]);
      }
    }
    if (conflicts.length) {
      return refuse(conflicts.map(path => `Applied patch to '${path}' with conflicts.\nU ${path}`).join('\n'), 1);
    }
  };

  return {
    /* A patch of the changes of some files, in git's unified form. It is the document the shelf keeps of them, and
       `apply` reads it back: nothing else does. */
    patch: async (dir, [paths]) => {
      const head = await headOf(dir);
      const committed = head
        ? await filesOf(at(dir), (await commitOf(dir, head, new Set())).tree)
        : new Map<string, Leaf>();
      let out = '';
      for (const path of [...(paths as string[])].sort(textOrder)) {
        const before = committed.get(path);
        const exists = await fs.promises.lstat(`${dir}/${path}`).then(
          () => true,
          () => false,
        );
        if (!before && !exists) {
          continue;
        }
        const old = before ? decoder.decode((await git.readBlob({ ...at(dir), oid: before.oid })).blob) : '';
        const now = exists ? decoder.decode(await contentOf(dir, path)) : '';
        const oldOid = before?.oid ?? ZERO;
        const newOid = exists ? await hashOf(dir, path) : ZERO;
        if (oldOid === newOid) {
          continue;
        }
        const fileMode = exists ? worktreeMode(await fs.promises.lstat(`${dir}/${path}`)) : 0;
        out += `diff --git a/${path} b/${path}\n`;
        if (!before) {
          out += `new file mode ${mode(fileMode)}\nindex 0000000..${short(newOid)}\n`;
        } else if (!exists) {
          out += `deleted file mode ${mode(before.mode)}\nindex ${short(oldOid)}..0000000\n`;
        } else if (before.mode !== fileMode) {
          out += `old mode ${mode(before.mode)}\nnew mode ${mode(fileMode)}\nindex ${short(oldOid)}..${short(newOid)}\n`;
        } else {
          out += `index ${short(oldOid)}..${short(newOid)} ${mode(fileMode)}\n`;
        }
        const body = hunks(old, now);
        if (body) {
          out += `--- ${before ? `a/${path}` : '/dev/null'}\n+++ ${exists ? `b/${path}` : '/dev/null'}\n${body}`;
        }
      }
      return asBuffer(encoder.encode(out));
    },
    apply: async (dir, [file]) => applyPatch(dir, String(file)),
  };
}
