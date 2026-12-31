/* Building and checking a workspace or a crate with cargo (calls.ts). */
import type { ToolCall } from '../../../../../../core/platform/service/tool-call';
import type { ToolDeclaring } from '../../../../../../core/platform/service/tool-service';
import { builtSaid } from '../../../../../ide/ide-debug/0.0.1/public';
import { consoled } from '../../../../../ide/ide-console/0.0.1/public';
import { buildSaid } from '../../results';
import { cargoOf, profileFor, type Profile } from '../../settings';
import type { Built } from './results';
import { PROFILE, args, placeOf, profiled, seenBy, folderOf, ranCargo, heard, diagnosticsIn, tailOf } from './cargo';

/** Makes the calls that build and check: what they are for in words, and what cargo is told so. */
export const makingOf =
  (
    tool: ToolDeclaring,
    { what, What, every }: { readonly what: string; readonly What: string; readonly every: readonly string[] },
  ) =>
  (word: 'build' | 'check', title: string): ToolCall<{ profile?: Profile }, Built> => ({
    title: `${title} ${what}`,
    arguments: args({ profile: PROFILE }),
    async run({ profile }, host) {
      const { root, file } = placeOf(host);
      const cargo = await cargoOf(host, tool);
      const release = profiled(await profileFor(host, profile));
      const { folder, from } = await seenBy(cargo, root, folderOf(file));
      const words = [word, ...every, ...release, '--message-format=json'];
      const ran = await consoled(host, { key: word, label: title }, output =>
        ranCargo(heard(cargo, output), root, folder, words),
      );
      const said = buildSaid(ran.out);
      return {
        ok: ran.code === 0,
        code: ran.code,
        diagnostics: diagnosticsIn(folder, from, said, ran),
        tail: tailOf(`${said.rendered}\n${ran.err}`),
      };
    },
    agent: {
      description:
        word === 'build'
          ? `Builds ${what} with cargo build and says what the compiler found wrong, by file and line.`
          : `Checks ${what} with cargo check, which finds what a build would without making the programs, and says what is wrong, by file and line.`,
      meta: {
        title: `${title} ${what}`,
        effect: { does: 'changes', repeatable: true },
        when:
          word === 'build'
            ? 'Use it where the programs themselves are needed; to find out whether a change compiles, check is faster.'
            : 'Use it after a change to the code, to find out whether it compiles.',
      },
      said: built =>
        word === 'check' && built.ok && !built.diagnostics.length
          ? `${What} compiles: nothing is wrong.`
          : builtSaid(built, What),
    },
  });
