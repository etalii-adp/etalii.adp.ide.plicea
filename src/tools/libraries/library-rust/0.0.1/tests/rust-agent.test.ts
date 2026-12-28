/* What the calls of the Rust tools answer the agent a person set (../calls.ts), with a real cargo: a crate is checked
   and built, what does not compile is said by file and line, its tests say what passed and why one failed, and its
   program runs with what it is given until it ends or its time is up. Left out where cargo is not there. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, before, test } from 'node:test';
import type { ToolCall } from '../../../../../core/platform/service/tool-call';
import type { ToolCallIo, ToolServiceHost } from '../../../../../core/platform/service/tool-service';
import { files } from '../../../../ide/ide-io/0.0.1/service/public';
import { processesOf } from '../../../../ide/ide-io/0.0.1/service/processes-of';
import { cargoCalls } from '../public';
import { standIn } from '../../../../../../test/support/stand-in';

const cargo = (() => {
  try {
    execFileSync('cargo', ['--version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();
const skip = cargo ? false : 'needs cargo';
const tool = { kind: { called: 'code-rust-solution' }, io: { commands: ['cargo'] } };
const io = standIn<ToolCallIo>({ home: tmpdir(), files, ...processesOf(tool) });
const CRATE = 'readings/Cargo.toml';
const FILES: Readonly<Record<string, string>> = {
  'Cargo.toml': '[workspace]\nmembers = ["readings"]\nresolver = "2"\n',
  [CRATE]: '[package]\nname = "readings"\nversion = "1.0.0"\nedition = "2021"\n',
  'readings/src/main.rs': `fn twice(n: i32) -> i32 {
    n * 2
}
fn main() {
    let given: Vec<String> = std::env::args().skip(1).collect();
    println!("result {} {}", twice(2), given.join(" "));
    if given.iter().any(|one| one == "wait") {
        std::thread::sleep(std::time::Duration::from_secs(60));
    }
}
#[cfg(test)]
mod tests {
    #[test]
    fn doubles() {
        assert_eq!(super::twice(2), 4);
    }
    #[test]
    fn fails() {
        assert_eq!(super::twice(2), 5, "twice two");
    }
}
`,
};
let root = '';
before(async () => {
  root = await mkdtemp(join(tmpdir(), 'plicea-rust-'));
  for (const [path, text] of Object.entries(FILES)) {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), text);
  }
});
after(() => rm(root, { recursive: true, force: true }));

/* what the agent is told of a call */
async function told(name: string, args: Record<string, unknown> = {}): Promise<string> {
  const host = standIn<ToolServiceHost>({
    project: 'project',
    item: 'one',
    push: () => undefined,
    settingOf: () => Promise.resolve(undefined),
    where: { root, file: join(root, 'Cargo.toml') },
    offered: { ownComputer: true, online: false, processes: true, network: true },
    io: () => io,
  });
  const one = cargoCalls(tool, { solution: true })[name] as ToolCall<Record<string, unknown>, unknown>;
  assert.ok(one.agent, `${name} is offered the agent`);
  return one.agent.said(await one.run(args, host), args);
}

test('a workspace is checked and built, and what does not compile is said on its line', { skip }, async () => {
  assert.equal(await told('check'), 'The workspace compiles: nothing is wrong.');
  assert.equal(await told('build'), 'The workspace built.');
  const main = join(root, 'readings/src/main.rs');
  await writeFile(main, 'fn main() {\n    let n: i32 = "two";\n}\n');
  const wrong = await told('check');
  await writeFile(main, FILES['readings/src/main.rs'] ?? '');
  assert.match(wrong, /did not build/);
  assert.match(wrong, /readings\/src\/main\.rs:2:\d+: error E0308/);
});

test('its tests say how many passed and why one failed', { skip }, async () => {
  const said = await told('test');
  assert.match(said, /The tests of the workspace: 1 passed, 1 failed, 0 skipped\./);
  assert.match(said, /tests::fails failed/);
  assert.match(said, /twice two/);
});

test('its program runs to its end, or until its time is up', { skip }, async () => {
  const program = { program: 'readings', crate: CRATE };
  const ran = await told('run_program', { ...program, arguments: ['of', 'two words'] });
  assert.match(ran, /ended with exit code 0/);
  assert.match(ran, /result 4 of two words/);
  assert.match(
    await told('run_program', { ...program, arguments: ['wait'], seconds: 3 }),
    /ran for 3 seconds and was stopped then/,
  );
  await assert.rejects(told('run_program', { ...program, program: 'other' }), /Its programs are: readings\./);
});
