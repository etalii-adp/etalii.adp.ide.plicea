/* What the shared code offers that only one tool uses (Peter, 2026-12-24). The code outside src/tools/ is for every tool
   and for the page and the program around them; what serves a single tool belongs in the folder of that tool. A check
   of names (checks.mjs, kindNamesIn) sees a tool that is named; this one sees code that names none. Run by
   checks.mjs, with what is still allowed in checks.single.json. */
import { posix } from 'node:path';
import { statementsIn } from './statements.mjs';

const TOOL = /^src\/tools\/((?:external\/github|[\w-]+)\/[\w-]+)\//;
const SHARED = 'shared';
const ALL = '*';
/* the words a declaration can have before its name, and those that say what is declared */
const BEFORE = new Set(['default', 'declare', 'abstract', 'async']);
const DECLARES = new Set(['const', 'let', 'function', 'class', 'interface', 'type', 'enum']);
/* the code of the contract, which is written by the build whole, whoever uses it */
const GENERATED = /\/gen\//;
const DYNAMIC = /\bimport\('(\.[^']+)'/g;
const WORDS = /[A-Za-z_$][\w$]*/g;

/* the names a statement takes, each as the module calls it and as it is called here; ALL for a whole module */
function namesOf(takes) {
  const found = [];
  const [open, close] = [takes.indexOf('{'), takes.indexOf('}')];
  for (const one of open < 0 ? [] : takes.slice(open + 1, close).split(',')) {
    /* name, name as other, type name, type name as other */
    const words = one.split(/\s/).filter(Boolean);
    const [name, , as] = words[0] === 'type' && words.length > 1 && words[1] !== 'as' ? words.slice(1) : words;
    if (name) {
      found.push([name, as ?? name]);
    }
  }
  if (takes.includes('*')) {
    found.push([ALL, ALL]);
  }
  const alone = takes.replace(/^type\s+/, '').match(/^[\w$]+/)?.[0];
  if (alone) {
    found.push(['default', alone]);
  }
  return found;
}

/* what a part of a module declares: its name, none where it declares nothing, and whether it is exported */
function declaredIn(part) {
  const words = part.slice(0, 200).split(/[^\w$*{[]+/);
  let at = 0;
  const exported = words[at] === 'export';
  at += exported ? 1 : 0;
  while (BEFORE.has(words[at])) {
    at++;
  }
  if (!DECLARES.has(words[at]?.replace('*', ''))) {
    return { exported };
  }
  at += words[at] === 'const' && words[at + 1] === 'enum' ? 2 : 1;
  return { exported, name: words[at]?.match(/^[\w$]+/)?.[0] };
}

/* the declarations a module is made of, each with its name, whether it is exported and the words in it; what declares
   nothing runs as the module is loaded, and has no name */
function partsOf(text) {
  const parts = [];
  const exported = new Set();
  for (const part of text.split(/\n(?=[A-Za-z_$@])/)) {
    /* what is imported, and what is handed on from another module, is read as statements */
    const lists = /^export\s+(?:type\s+)?[{*]/.test(part);
    if (lists && !statementsIn(part).length) {
      for (const [name] of namesOf(part.slice(part.indexOf('{')))) {
        exported.add(name);
      }
    }
    if (lists || /^import\s/.test(part)) {
      continue;
    }
    const declared = declaredIn(part);
    if (declared.exported && declared.name) {
      exported.add(declared.name);
    }
    parts.push({ name: declared.name, words: new Set(part.match(WORDS)) });
  }
  return { parts, exported };
}

/* Every export of the shared code that is used by one tool and by nothing else, as `file#name` with the tool. A use
   within the module counts for whoever uses the declaration it is in, so that a helper of what one tool uses is that
   tool's as well. A module handed on by another (the tool kit, the faces of the IDE's tools) is no use of it. The texts
   are without their comments and without the versions of the tools in their paths. */
export function usedByOneTool(texts) {
  const modules = new Map();
  const resolve = (file, module) => {
    const at = posix.join(posix.dirname(file), module);
    return [at, `${at}.ts`, `${at}.tsx`, `${at}/index.ts`].find(one => texts[one] !== undefined);
  };
  for (const [file, text] of Object.entries(texts)) {
    if (!/\.tsx?$/.test(file)) {
      continue;
    }
    const taken = [];
    const handed = [];
    for (const one of statementsIn(text)) {
      const from = one.module.startsWith('.') ? resolve(file, one.module) : undefined;
      if (from) {
        (one.word === 'export' ? handed : taken).push(...namesOf(one.takes).map(([name, as]) => ({ from, name, as })));
      }
    }
    for (const [, module] of text.matchAll(DYNAMIC)) {
      const from = resolve(file, module);
      if (from) {
        taken.push({ from, name: ALL, as: ALL });
      }
    }
    modules.set(file, { taken, handed, ...partsOf(text) });
  }

  /* who uses each export, where it is declared */
  const users = new Map();
  const use = (file, name, who, seen = new Set()) => {
    const key = `${file}#${name}`;
    const module = modules.get(file);
    if (!module || seen.has(key)) {
      return;
    }
    seen.add(key);
    for (const one of name === ALL ? module.exported : module.exported.has(name) ? [name] : []) {
      const at = `${file}#${one}`;
      users.set(at, (users.get(at) ?? new Set()).add(who));
    }
    for (const one of module.handed) {
      if (name === ALL || one.name === ALL || one.as === name) {
        use(one.from, name === ALL || one.name !== ALL ? one.name : name, who, seen);
      }
    }
    /* what a module takes in and exports by a list of names */
    for (const one of module.exported.has(name) ? module.taken : []) {
      if (one.as === name) {
        use(one.from, one.name, who, seen);
      }
    }
  };
  for (const [file, { taken }] of modules) {
    const who = TOOL.exec(file)?.[1] ?? SHARED;
    for (const one of taken) {
      use(one.from, one.name, who);
    }
  }

  const found = new Map();
  for (const [file, { parts, exported }] of modules) {
    if (TOOL.test(file) || GENERATED.test(file)) {
      continue;
    }
    for (const name of exported) {
      const all = new Set();
      const seen = new Set();
      const reach = [name];
      while (reach.length) {
        const next = reach.pop();
        if (seen.has(next)) {
          continue;
        }
        seen.add(next);
        for (const who of users.get(`${file}#${next}`) ?? []) {
          all.add(who);
        }
        for (const part of parts) {
          if (part.name !== next && part.words.has(next)) {
            if (part.name) {
              reach.push(part.name);
            } else {
              all.add(SHARED);
            }
          }
        }
      }
      if (all.size === 1 && !all.has(SHARED)) {
        found.set(`${file}#${name}`, [...all][0]);
      }
    }
  }
  return found;
}

/* What is refused: an export only one tool uses that checks.single.json does not list for that tool, and a listed one
   that is no longer so. */
export function singleUsesIn(texts, allowed) {
  const found = [];
  const used = usedByOneTool(texts);
  const listed = new Map(Object.values(allowed).flatMap(group => group.exports.map(one => [one, group.tool])));
  for (const [one, tool] of used) {
    if (listed.get(one) !== tool) {
      const [file, name] = one.split('#');
      found.push(
        `${file}: only the tool src/tools/${tool} uses ${name}; it belongs in the folder of that tool, or in checks.single.json with the reason it is shared`,
      );
    }
  }
  for (const [one, tool] of listed) {
    if (used.get(one) !== tool) {
      found.push(`checks.single.json: ${one} is no longer used by ${tool} alone; take it off the list`);
    }
  }
  return found;
}
