/* The compiler of TypeScript beside the service (src/core/platform/service/tool-work.ts): it checks a folder from what it
   is handed (../work.ts), and says what it lacks. The compiler and the declarations are loaded when it is first asked. */
import type { ToolWork } from '../../../../../core/platform/service/tool-work';
import type { CheckAnswer, CheckAsked } from '../work';
import { FolderCompiler, type Declarations } from './compile';

/* the folders whose programs are kept for their next check, the one that was checked longest ago let go first: a
   program holds the syntax of every file it read */
const KEPT = 4;
const folders = new Map<string, FolderCompiler>();
let declarations: Declarations | undefined;

/* the texts of the declarations by the paths they are looked for at */
async function declared(): Promise<Declarations> {
  const [language, react, csstype] = await Promise.all([
    import('package-texts:typescript-6/lib/lib*.d.ts'),
    import('package-texts:@types/react/*'),
    import('package-texts:csstype/*'),
  ]);
  return { language: language.texts, packages: { '@types/react': react.texts, csstype: csstype.texts } };
}

export const work: ToolWork = {
  async run(request): Promise<CheckAnswer> {
    const asked = request as CheckAsked;
    const { default: ts } = await import('typescript-6');
    declarations ??= await declared();
    const was = folders.get(asked.item);
    folders.delete(asked.item);
    if (asked.since && was?.token !== asked.since) {
      return { lost: true };
    }
    const folder = asked.since && was ? was : new FolderCompiler(ts, declarations);
    folders.set(asked.item, folder);
    for (const item of [...folders.keys()].slice(0, -KEPT)) {
      folders.delete(item);
    }
    return folder.check(asked);
  },
};
