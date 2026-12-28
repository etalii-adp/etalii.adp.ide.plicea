/* The sessions of Claude Code on this computer, read from its files. */
import type { Model, Source } from '../../format/read';
import { COORDINATOR, MODELS, RUNNING_MS, SEND_MS, folderKeyOf, isClaudeProject } from './local';
import { LocalSessions } from './local-source/local-sessions';

/* The Claude sessions of this computer, read from their files. */
export class LocalSource extends LocalSessions implements Source {
  watch(project: string, _chosen: string | undefined, changed: (topic: string) => void): () => void {
    const claude = isClaudeProject(project);
    const watched = new Map<string, () => void>();
    const tell = (names: string[]): void => {
      changed('threads');
      for (const name of names) {
        if (name.endsWith('.jsonl')) {
          changed(`messages:${name.slice(0, -'.jsonl'.length)}`);
          if (claude) {
            changed(`messages:${COORDINATOR}`);
          }
        }
      }
    };
    /* the folders the project's sessions are in, and any folder that comes, as a worktree or a new thread's */
    const follow = async (): Promise<void> => {
      this.scan = undefined;
      const folders = new Set((await this.of(project).catch(() => [])).map(one => one.folder));
      if (!claude) {
        for (const entry of await this.io.files.list(this.root()).catch(() => [])) {
          if (entry.folder && folderKeyOf(entry.name) === folderKeyOf(project)) {
            folders.add(entry.name);
          }
        }
      }
      for (const folder of folders) {
        if (!watched.has(folder)) {
          watched.set(folder, this.io.files.watch(`${this.root()}/${folder}`, tell));
        }
      }
    };
    /* the folder a project of folders is named by is watched at once, before the others are looked up */
    if (!claude) {
      watched.set(project, this.io.files.watch(`${this.root()}/${this.checked(project)}`, tell));
    }
    void follow();
    const root = this.io.files.watch(this.root(), () => {
      void follow().then(() => {
        changed('threads');
      });
    });
    return () => {
      root();
      for (const stop of watched.values()) {
        stop();
      }
      watched.clear();
    };
  }
  async models(project: string, thread?: string): Promise<Model[]> {
    const own =
      thread && thread !== COORDINATOR
        ? (await this.threads(project)).find(one => one.id === thread)?.model
        : undefined;
    return own && !MODELS.some(model => model.id === own) ? [...MODELS, { id: own, label: own }] : [...MODELS];
  }
  async send(project: string, thread: string, text: string, model?: string): Promise<void> {
    if (thread === COORDINATOR) {
      throw new Error(
        'The coordinator of a Claude project runs at claude.ai: send it a message in the project’s chat there.',
      );
    }
    const session = await this.session(project, thread);
    if (Date.now() - session.changed < RUNNING_MS) {
      throw new Error('This session is at work: send once it is done, so that two do not write into it at once.');
    }
    const cwd = session.told.cwd;
    if (!cwd) {
      throw new Error(`The folder session ${thread} worked in is not known, so it cannot be resumed.`);
    }
    const args = [
      '-p',
      '--resume',
      thread,
      ...(model && model !== 'default' ? ['--model', model] : []),
      '--output-format',
      'json',
      /* a message that starts with a dash is still a message, never an option of the command */
      text.startsWith('-') ? ` ${text}` : text,
    ];
    const ran = await this.io.run(this.command, args, { root: cwd, timeoutMs: SEND_MS });
    if (ran.code !== 0) {
      throw new Error(
        `${this.command} answered ${ran.code}: ${(ran.err || ran.out).trim().slice(0, 300) || 'nothing'}`,
      );
    }
  }
}
