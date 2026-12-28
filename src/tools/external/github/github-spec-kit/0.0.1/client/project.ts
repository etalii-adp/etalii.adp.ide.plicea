/* What a Spec Kit project is made of, read from the paths of the files of a level and from a few of their texts
   (etalii.adp spec 112, contracts/spec-kit-reading.md, sections 1 to 3). Nothing here reads a file: the designer hands
   it the paths and the texts it has. */
import type { TaskFile } from './tasks';
import { textOrder } from '../../../../../../core/platform/texts/order';
import { leading, nth, present } from '../../../../../../core/platform/present';

/* the tabs of a feature, in their order */
export const TABS = [
  'Specification',
  'Plan',
  'Research',
  'Data model',
  'Quickstart',
  'Contracts',
  'Checklists',
  'Tasks',
  'Other',
] as const;
export type Tab = (typeof TABS)[number];

/* one file of a feature: its tab, its path from the level's folder, its name inside the feature, and whether it is
   Markdown */
export interface Document {
  readonly tab: Tab;
  readonly path: string;
  readonly name: string;
  readonly markdown: boolean;
}
export interface Feature {
  /* its folder from the level's folder, its number, its name as its folder says it, and the group it is kept in */
  readonly folder: string;
  readonly number: string;
  readonly named: string;
  readonly group?: string | undefined;
  readonly documents: readonly Document[];
  /* the paths of its specification, plan, tasks and the Spec Kit Companion's record, where it has them */
  readonly spec?: string | undefined;
  readonly plan?: string | undefined;
  readonly tasks?: string | undefined;
  readonly companion?: string | undefined;
}
export interface Project {
  /* the folder of the project from the level's folder: empty for the level's own */
  readonly root: string;
  readonly constitution?: string | undefined;
  /* the other Markdown documents under .specify/memory/ */
  readonly memory: readonly string[];
  readonly features: readonly Feature[];
  /* the files directly under specs/ */
  readonly others: readonly string[];
  /* whether the folder holds .specify/ at all */
  readonly specify: boolean;
}

export type Stage = 'specified' | 'planned' | 'tasks' | 'implementing' | 'done';
export const STAGES: Readonly<Record<Stage, string>> = {
  specified: 'Specified',
  planned: 'Planned',
  tasks: 'Tasks written',
  implementing: 'Implementing',
  done: 'Done',
};

export { rootOf } from '../document';

const FEATURE = /^(\d+)-(.+)$/;
const NAMED: Readonly<Record<string, Tab>> = {
  'spec.md': 'Specification',
  'plan.md': 'Plan',
  'research.md': 'Research',
  'data-model.md': 'Data model',
  'quickstart.md': 'Quickstart',
  'tasks.md': 'Tasks',
};
const COMPANION = '.spec-context.json';

/* the tab of a file of a feature, by its name inside the feature */
function tabOf(name: string): Tab {
  if (Object.hasOwn(NAMED, name)) {
    return present(NAMED[name], 'NAMED[name]');
  }
  if (name.startsWith('contracts/')) {
    return 'Contracts';
  }
  if (name.startsWith('checklists/')) {
    return 'Checklists';
  }
  if (!name.includes('/') && name.endsWith('.spec.md')) {
    return 'Specification';
  }
  return 'Other';
}

/* The project of a folder, from the paths of the files of the level it is in (contract, section 2). */
export function projectOf(paths: readonly string[], root: string): Project {
  const under = root ? root + '/' : '';
  const memory: string[] = [];
  const others: string[] = [];
  let constitution: string | undefined;
  let specify = false;
  const files = new Map<string, { group?: string | undefined; names: string[] }>();
  for (const path of paths) {
    if (!path.startsWith(under)) {
      continue;
    }
    const rest = path.slice(under.length);
    if (rest.startsWith('.specify/')) {
      specify = true;
      if (rest === '.specify/memory/constitution.md') {
        constitution = path;
      } else if (rest.startsWith('.specify/memory/') && rest.endsWith('.md')) {
        memory.push(path);
      }
      continue;
    }
    if (!rest.startsWith('specs/')) {
      continue;
    }
    const parts = rest.slice('specs/'.length).split('/');
    if (parts.length === 1) {
      others.push(path);
      continue;
    }
    const grouped = !FEATURE.test(nth(parts, 0)) && parts.length > 2 && FEATURE.test(nth(parts, 1));
    if (!FEATURE.test(nth(parts, 0)) && !grouped) {
      continue;
    }
    const folder = under + 'specs/' + parts.slice(0, grouped ? 2 : 1).join('/');
    const held = files.get(folder) ?? { group: grouped ? parts[0] : undefined, names: [] };
    held.names.push(parts.slice(grouped ? 2 : 1).join('/'));
    files.set(folder, held);
  }
  const features = [...files].map(([folder, { group, names }]): Feature => {
    const [, number, named] = leading(
      present(
        FEATURE.exec(folder.slice(folder.lastIndexOf('/') + 1)),
        "FEATURE.exec(folder.slice(folder.lastIndexOf('/') + 1))",
      ),
      3,
    );
    const documents: Document[] = names
      .filter(name => name !== COMPANION)
      .map(name => ({ tab: tabOf(name), path: folder + '/' + name, name, markdown: name.endsWith('.md') }));
    /* of two specifications, spec.md is the one, and the rest are other files */
    const specs = documents.filter(one => one.tab === 'Specification');
    const spec = specs.find(one => one.name === 'spec.md') ?? (specs.length === 1 ? specs[0] : undefined);
    const shown = documents.map(one =>
      one.tab === 'Specification' && one !== spec ? { ...one, tab: 'Other' as const } : one,
    );
    shown.sort((a, b) => TABS.indexOf(a.tab) - TABS.indexOf(b.tab) || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    const at = (name: string): string | undefined => (names.includes(name) ? folder + '/' + name : undefined);
    return {
      folder,
      number,
      named: named.replace(/-/g, ' '),
      ...(group ? { group } : {}),
      documents: shown,
      ...(spec ? { spec: spec.path } : {}),
      ...(at('plan.md') ? { plan: at('plan.md') } : {}),
      ...(at('tasks.md') ? { tasks: at('tasks.md') } : {}),
      ...(at(COMPANION) ? { companion: at(COMPANION) } : {}),
    };
  });
  features.sort(
    (a, b) =>
      (a.group ?? '').localeCompare(b.group ?? '') ||
      Number(a.number) - Number(b.number) ||
      a.folder.localeCompare(b.folder),
  );
  return {
    root,
    constitution,
    memory: memory.sort(textOrder),
    features,
    others: others.sort(textOrder),
    specify,
  };
}

/* The stage of a feature, from the documents it has and the ticks of its tasks (contract, section 3). */
export function stageOf(feature: Feature, tasks: TaskFile | undefined): Stage {
  if (feature.tasks) {
    const done = tasks?.tasks.filter(task => task.done).length ?? 0;
    const all = tasks?.tasks.length ?? 0;
    if (all && done === all) {
      return 'done';
    }
    if (done) {
      return 'implementing';
    }
    return 'tasks';
  }
  return feature.plan ? 'planned' : 'specified';
}

/* what a specification says of itself at its top: its title, its status line and its branch, as they are written */
export interface SpecHead {
  readonly title?: string;
  readonly status?: string;
  readonly branch?: string;
}
/* What the head of a specification says: its title, status, branch and date. */
export function headOf(text: string): SpecHead {
  const title = /^# (.+)$/m
    .exec(text)?.[1]
    ?.replace(/^Feature Specification:\s*/, '')
    .trim();
  const status = /^\*\*Status\*\*:\s*(?!\s)(.+)$/m.exec(text)?.[1]?.trim();
  const branch = /^\*\*Feature Branch\*\*:\s*`?([^`|\n]+?)`?(\s|$)/m.exec(text)?.[1]?.trim();
  return { ...(title ? { title } : {}), ...(status ? { status } : {}), ...(branch ? { branch } : {}) };
}

/* what the Spec Kit Companion recorded last of a feature: its step and its status; nothing where it does not read */
export function companionOf(text: string): { step: string; status: string } | undefined {
  try {
    const read = JSON.parse(text) as { currentStep?: unknown; status?: unknown };
    const step = typeof read.currentStep === 'string' ? read.currentStep : '';
    const status = typeof read.status === 'string' ? read.status : '';
    return step || status ? { step, status } : undefined;
  } catch {
    return undefined;
  }
}

/* a path relative to a file, resolved from the level's folder; nothing where it leaves the level or is an address of
   the web */
export function resolved(from: string, address: string): string | undefined {
  if (/^[a-z][a-z0-9+.-]*:/i.test(address) || address.startsWith('//') || address.startsWith('#')) {
    return undefined;
  }
  const plain = address.split(/[?#]/)[0];
  if (!plain) {
    return undefined;
  }
  const at = from.split('/').slice(0, -1);
  for (const part of plain.split('/')) {
    if (part === '..') {
      if (!at.length) {
        return undefined;
      }
      at.pop();
    } else if (part && part !== '.') {
      at.push(part);
    }
  }
  return at.join('/');
}
