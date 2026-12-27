/* The TypeScript Dependencies tool: what its reader finds in programs that make their classes by hand, and in those of
   NestJS, tsyringe and InversifyJS. Nothing of them is installed or run. */
import assert from 'node:assert/strict';
import { readFile, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { tempFolder, write } from '../../../../../../test/support/for-tools';
import type { ToolServiceHost } from '../../../../../core/platform/service/tool-service';
import { files } from '../../../../ide/ide-io/0.0.1/service/public';
import { type Analysis, analysisOf, readDependencies } from '../../../../libraries/library-dependencies/0.0.1/public';
import { readSource } from '../service/reader';
import { standIn } from '../../../../../../test/support/stand-in';

const host = standIn<ToolServiceHost>({ io: () => ({ files }) });
const PACKAGE = '{ "name": "works", "type": "module", "scripts": { "start": "node src/main.ts" } }';

async function read(sources: Record<string, string>, of = ''): Promise<Analysis> {
  const folder = await tempFolder('nodejs-dependencies');
  try {
    await write(folder, { 'package.json': PACKAGE, ...sources });
    return analysisOf(await readSource(host, { root: folder, file: join(folder, of) }));
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}
const bare = (name = ''): string => name.split('.').slice(-1).join();
const said = ({ registrations }: Analysis): string[] =>
  registrations.map(
    ({ service, type, life, when }) =>
      `${bare(service)}: ${bare(type)} ${life}${(when ?? []).map(one => ` [${'values' in one ? one.values.join() : 'any'}]`).join('')}`,
  );

const FEEDS = `
export interface Feed { next(): string }
export class Clock { now() { return 1; } }
export class LiveFeed implements Feed { constructor(private readonly clock: Clock) {} next() { return String(this.clock.now()); } }
export class FileFeed implements Feed { constructor(private readonly path = 'feed.json') {} next() { return this.path; } }
`;

test('a program that makes its classes itself is read, with the conditions it chooses by', async () => {
  const found = await read({
    'src/feeds.ts': FEEDS,
    'src/main.ts': `import { Clock, FileFeed, LiveFeed, type Feed } from './feeds.ts';
class Printer { print(text: string) { console.log(text); } }
class Report {
  printer?: Printer;
  constructor(private readonly feed: Feed) {}
  run() { this.printer?.print(this.feed.next()); }
}
function feedOf(kind: string): Feed {
  switch (kind) {
    case 'live': return new LiveFeed(new Clock());
    case 'file': return new FileFeed();
    default: throw new Error(kind);
  }
}
const report = new Report(feedOf(process.env.FEED ?? 'live'));
if (process.argv.includes('--print')) { report.printer = new Printer(); }
report.run();
`,
  });
  assert.deepEqual(
    found.switches.map(one => [one.code, one.values.map(value => value.label)]),
    [
      ['process.env.FEED', ['live', 'file']],
      ["process.argv.includes('--print')", ['Yes', 'No']],
    ],
  );
  assert.deepEqual(said(found).sort(), [
    'Clock: Clock singleton [live]',
    'Feed: FileFeed singleton [file]',
    'Feed: LiveFeed singleton [live]',
    'Printer: Printer singleton [Yes]',
    'Report: Report singleton',
  ]);
  const takes = (label: string) =>
    found.types.find(one => one.label === label)?.takes?.map(one => [one.name, one.by ?? 'constructor', !!one.value]);
  assert.deepEqual(takes('Report'), [
    ['feed', 'constructor', false],
    ['printer', 'property', false],
  ]);
  assert.deepEqual(takes('FileFeed'), [['path', 'constructor', true]]);
});

test('the modules of NestJS are followed', async () => {
  const found = await read({
    'src/main.ts': `import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
async function start() { const app = await NestFactory.create(AppModule); await app.listen(3000); }
void start();
`,
    'src/app.module.ts': `import { Controller, Inject, Injectable, Module, Scope } from '@nestjs/common';
interface Mailer { send(): void }
const MAILER = Symbol('MAILER');
@Injectable({ scope: Scope.REQUEST }) class Asker { id() {} }
@Injectable() class Smtp implements Mailer { constructor(private readonly asker: Asker) {} send() {} }
class NoMailer implements Mailer { send() {} }
@Injectable() class Users { constructor(@Inject(MAILER) private readonly mailer: Mailer) {} }
@Controller('users') class UsersController { constructor(private readonly users: Users) {} }
@Module({
  controllers: [UsersController],
  providers: [Users, Asker, { provide: MAILER, useClass: process.env.MAIL === 'smtp' ? Smtp : NoMailer }],
})
export class AppModule {}
`,
  });
  assert.deepEqual(said(found).sort(), [
    'Asker: Asker scoped',
    'MAILER: NoMailer singleton [Other]',
    'MAILER: Smtp singleton [smtp]',
    'Users: Users singleton',
    'UsersController: UsersController singleton',
  ]);
  assert.deepEqual(
    found.roots.map(one => bare(one.type)),
    ['UsersController'],
  );
});

test('the containers of tsyringe and InversifyJS are followed', async () => {
  const found = await read({
    'src/main.ts': `import { container, injectable, singleton, inject as asks } from 'tsyringe';
@singleton() class Db { query() {} }
@injectable() class Repository { constructor(private readonly db: Db, @asks('Clock') private readonly clock: unknown) {} all() {} }
container.register('Clock', { useValue: { now: () => 1 } });
container.resolve(Repository).all();
`,
  });
  assert.deepEqual(said(found).sort(), ['Clock:  singleton', 'Db: Db singleton', 'Repository: Repository transient']);
  const bound = await read({
    'src/main.ts': `import { Container, inject, injectable } from 'inversify';
const TYPES = { Tool: Symbol.for('Tool'), Worker: Symbol.for('Worker') };
interface Tool { use(): string }
interface Worker { work(): string }
@injectable() class Hammer implements Tool { use() { return 'hit'; } }
@injectable() class Smith implements Worker { constructor(@inject(TYPES.Tool) private readonly tool: Tool) {} work() { return this.tool.use(); } }
const container = new Container();
container.bind<Tool>(TYPES.Tool).to(Hammer).inSingletonScope();
container.bind<Worker>(TYPES.Worker).to(Smith);
container.get<Worker>(TYPES.Worker).work();
`,
  });
  assert.deepEqual(said(bound).sort(), ['Tool: Hammer singleton', 'Worker: Smith transient']);
});

test('the file the Outage Dashboard of the Atlas Platform keeps is what its source says', async () => {
  const folder = resolve('examples/outage-dashboard');
  const kept = readDependencies(await readFile(join(folder, '.dependencies.adp'), 'utf8')).document;
  const found = analysisOf(await readSource(host, { root: folder, file: folder }));
  assert.deepEqual(said(kept).sort(), said(found).sort());
  /* the file of a folder that the program hands on is the .adp in it */
  const byFile = analysisOf(await readSource(host, { root: folder, file: join(folder, '.adp') }));
  assert.deepEqual(byFile, found);
  assert.deepEqual(
    kept.switches.map(one => one.label),
    ['Outage store', 'Outage region', 'Log'],
  );
});
