/* The program of a test that is not about git runs no git: importing this hands it a runner at the level of the git
   table (src/core/git/program/run.ts) that answers as git does in a folder that is no repository. Every row is still checked
   against the table first, so a value git would be handed wrongly fails here as it does with git. A test that asks
   anything more of git fails with the name of the row, and belongs with the tests of real git (`real-git: yes`, see
   test/unit/run.mjs). Starting git hundreds of times per file was most of the time these tests took, above all on
   Windows. */
import { GitRefused, useGitRunner, type Ran } from '../../src/core/git/program/run';

const answer = (out: string): Ran => ({ out, bytes: Buffer.from(out), said: '', code: 0 });

useGitRunner((within, name) => {
  if (name === 'version') {
    return Promise.resolve(answer('git version 2.50.0\n'));
  }
  if (name === 'where') {
    return Promise.reject(new GitRefused('fatal: not a git repository (or any of the parent directories): .git', 128));
  }
  return Promise.reject(
    new Error(`This test runs no git, and the program asked it for the row "${name}" in ${within}.`),
  );
});
