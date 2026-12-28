/* What the notebook's page asks its service (src/core/platform/service/tool-service.ts, ToolCalls) to run its cells
   (etalii.adp spec 123, FR-044): the text files of the notebook's folder, which Python in the page finds beside the
   notebook, and the files the cells changed written back as one command of the person, which they allow in the
   notebook's settings. Wherever Plicea runs, the online version included. */
import type { ToolCall } from '../../../../../../core/platform/service/tool-call';
import type { ToolServiceHost } from '../../../../../../core/platform/service/tool-service';
import { textOrder } from '../../../../../../core/platform/texts/order';

/* the most files, and the most text all of them hold, that a kernel is handed */
export const MOST_FILES = 2000;
export const MOST_TEXT = 200_000_000;
/* folders no cell reads its data from, which a folder of code holds */
const PASSED = new Set(['.git', 'node_modules', '__pycache__', '.venv', '.ipynb_checkpoints']);

/** The folder of an address from the project's root, '' for the root. */
export const folderOf = (address: string): string => address.slice(0, Math.max(0, address.lastIndexOf('/')));

/** The text files under a folder of the project, by their paths from it, as far as the limits go. */
export async function filesUnder(
  host: Pick<ToolServiceHost, 'text' | 'names'>,
  folder: string,
): Promise<{ files: Record<string, string>; left: number }> {
  const files: Record<string, string> = {};
  let held = 0;
  let left = 0;
  const walk = async (at: string, from: string): Promise<void> => {
    for (const name of [...((await host.names?.(at)) ?? [])].sort(textOrder)) {
      if (PASSED.has(name) || name.endsWith('.ipynb')) {
        continue;
      }
      const address = at ? `${at}/${name}` : name;
      const relative = from ? `${from}/${name}` : name;
      if (Object.keys(files).length >= MOST_FILES) {
        left++;
        continue;
      }
      const text = await host.text?.(address);
      if (text === undefined) {
        await walk(address, relative);
        continue;
      }
      if (held + text.length > MOST_TEXT) {
        left++;
        continue;
      }
      held += text.length;
      files[relative] = text;
    }
  };
  await walk(folder, '');
  return { files, left };
}

const files: ToolCall<Record<string, never>, { folder: string; files: Record<string, string>; left: number }> = {
  title: 'The files of the notebook’s folder',
  arguments: { type: 'object', properties: {} },
  async run(_, host) {
    const folder = folderOf(host.address ?? '');
    return { folder, ...(await filesUnder(host, folder)) };
  },
};

const write: ToolCall<{ files: ReadonlyArray<{ path: string; text: string }> }, { written: number }> = {
  title: 'The files the cells changed, written',
  arguments: {
    type: 'object',
    properties: {
      files: {
        type: 'array',
        description: 'The files the cells changed, each by its path from the notebook’s folder, with its whole text.',
        maxItems: MOST_FILES,
        items: {
          type: 'object',
          properties: {
            path: {
              type: 'string',
              description: 'Its path from the notebook’s folder.',
              minLength: 1,
              maxLength: 1000,
            },
            text: { type: 'string', description: 'Its whole text.' },
          },
          required: ['path', 'text'],
        },
      },
    },
    required: ['files'],
  },
  async run({ files: changed }, host) {
    if (!host.rewrite) {
      throw new Error('The files the cells changed cannot be written here.');
    }
    if ((await host.setting('writeFiles')) !== true) {
      throw new Error(
        'Cells write no files: Let cells write files is off in the settings of the Jupyter Notebook Editor.',
      );
    }
    const folder = folderOf(host.address ?? '');
    const refused = changed.find(one => one.path.startsWith('/') || one.path.split('/').includes('..'));
    if (refused) {
      throw new Error(`${refused.path} is no path in the notebook’s folder.`);
    }
    const all = Object.fromEntries(changed.map(one => [folder ? `${folder}/${one.path}` : one.path, one.text]));
    if (Object.keys(all).length) {
      await host.rewrite('Write the files the notebook’s cells changed', all);
    }
    return { written: Object.keys(all).length };
  },
};

export const calls = { files, write };
