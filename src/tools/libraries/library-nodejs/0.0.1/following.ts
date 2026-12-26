/* An installation or a build that is followed while it runs (etalii.adp spec 124, FR-015): what its commands write
   shows in the Console tool window as it comes (ide-console), and a person can stop it, which ends the command that runs
   with every process it started and starts none after it. */
import type { ToolServiceHost } from '../../../../core/platform/service/tool-service';
import { consoled, type ConsoleOutput } from '../../../ide/ide-console/0.0.1/public';

/** What the pages are told as an installation or a build starts, under the topic STARTED, and once it ended, under
    ENDED, whoever started it: a page or the agent. */
export interface WorkStarted {
  readonly run: string;
  readonly item: string;
  readonly doing: 'install' | 'build';
}
export interface WorkEnded<T> extends WorkStarted {
  /* what it came to; none where it was refused */
  readonly built?: T;
}
export const STARTED = 'started';
export const ENDED = 'ended';

/** An installation or a build that runs. */
export interface Following {
  /* whether a person stopped it: nothing more is started for it */
  readonly stopped: () => boolean;
  /* ide-io, whose commands write to the console */
  readonly io: ConsoleOutput['io'];
}

/** What the console calls an installation or a build. */
export const OUTPUTS = {
  install: { key: 'install', label: 'Install' },
  build: { key: 'build', label: 'Build' },
  test: { key: 'test', label: 'Tests' },
} as const;
/** What it calls the output of a script, of the item or of a package of it by the path of its package.json. */
export const scriptOutput = (script: string, of?: string): { readonly key: string; readonly label: string } => {
  const folder = of?.replace(/[\\/]?package\.json$/, '');
  return { key: `run ${folder ? `${folder} ` : ''}${script}`, label: `${folder ? `${folder} ` : ''}${script}` };
};

/** Does an installation or a build so that the pages follow it, whoever started it. */
export function followed<T>(
  host: ToolServiceHost,
  doing: WorkStarted['doing'],
  work: (following: Following) => Promise<T>,
): Promise<T> {
  return consoled(host, OUTPUTS[doing], async output => {
    const about: WorkStarted = { run: output.id, item: host.item, doing };
    host.push(STARTED, about);
    let built: T | undefined;
    try {
      built = await work(output);
      return built;
    } finally {
      host.push(ENDED, { ...about, ...(built === undefined ? {} : { built }) } satisfies WorkEnded<T>);
    }
  });
}
