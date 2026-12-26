/* What the Analysis view asks its service, and the agent with it: what is there of what an analysis needs, running one,
   stopping it, the last report, a rule explained, and the lines a finding or a gap in the coverage is at. One analysis
   runs at a time, as two builds of the same code get in each other's way. */
import type { AgentParameters } from '../../../../../../core/platform/service/agent';
import type { ToolCall, ToolCalls } from '../../../../../../core/platform/service/tool-call';
import type { ToolServiceHost } from '../../../../../../core/platform/service/tool-service';
import { newShortGuid } from '../../../../../../core/platform/ids';
import {
  configurationOf,
  sdkOf,
  slashed,
  type BuildDiagnostic,
  type TestResult,
} from '../../../../../libraries/library-dotnet/0.0.1/public';
import { consoleCalls, consoled, stopConsoled } from '../../../../../ide/ide-console/0.0.1/public';
import { ruleOf, type SonarRule } from '../../model/reading';
import {
  DONE,
  PROGRESS,
  QUALITIES,
  SEVERITIES,
  SEVERITY_SAID,
  minutesSaid,
  percentSaid,
  tookSaid,
  type AnalysisReport,
  type Checked,
  type DoneTold,
  type FindingSeverity,
  type Progress,
  type ProgressTold,
  type Quality,
  type RuleExplained,
  type Setup,
  type Step,
} from '../../model/report';
import { countedBy, effortIn, filtered, findingsSaid, leastCovered, ordered, toDo } from '../../model/query';
import { SETTING, scannerOf, scannerSaid, serverNamed, serverSaid } from '../../settings';
import { tool as declared } from '../../tool';
import { serverAt, TOKEN_REFUSED, type Server } from './http';
import { keepReport, keptReport } from './kept';
import {
  beginWords,
  buildErrors,
  buildWords,
  folderOf,
  joined,
  nameOf,
  resultsIn,
  Runner,
  scannerRefusal,
  taskOf,
  testTargets,
  testWords,
  tokenIn,
  withinOf,
} from './local';
import { readProject, taken } from './source';

const args = (properties: AgentParameters['properties'] = {}, required: readonly string[] = []): AgentParameters => ({
  type: 'object',
  properties,
  required,
});

const NO_PROGRAMS =
  'An analysis builds the code, so it needs Plicea on your own computer, with the .NET SDK and a SonarQube server.';
const NO_TOKEN = 'No token of SonarQube is set: set one in Settings > Tools > .NET Sonar analysis.';
const NO_REPORT = 'The code was not analysed yet: run the analysis first.';

/** What an analysis came to: its report, or the step it did not get past and why. */
export interface Analysed {
  readonly report: AnalysisReport | null;
  readonly failed?: { readonly step: Step; readonly why: string; readonly errors: readonly BuildDiagnostic[] };
  readonly stopped?: true;
}
/** What a page finds when it opens: the last report, and the analysis that runs. */
export interface State {
  /* the report is the one the page said it has, and is not sent again */
  readonly same?: true;
  readonly report: AnalysisReport | null;
  readonly progress: Progress | null;
  /* the last lines the analysis that runs wrote, and how many it wrote in all: a guest of a collaboration, whom the
     console is told nothing, reads them here */
  readonly lines: readonly string[];
  readonly written: number;
  /* what the levels say of taking in the tests and the coverage, until the person chooses in the view */
  readonly tests: boolean;
  readonly coverage: boolean;
}

/* the analysis that runs */
interface Running {
  readonly key: string;
  stop: () => void;
  progress: Progress;
  lines: string[];
  written: number;
}
let running: Running | undefined;
/* the lines a page that opens while an analysis runs is shown of it */
const SHOWN_LINES = 400;
const keyOf = (host: ToolServiceHost): string => `${host.account}/${host.project}/${host.item}`;

/** Ends what runs, as this version of the tool is unloaded. */
export function dispose(): void {
  running?.stop();
}

/* where the item's file is; refused where the program runs nothing */
function placeOf(host: ToolServiceHost): { root: string; file: string; at?: string } {
  if (!host.where || !host.offered.processes) {
    throw new Error(NO_PROGRAMS);
  }
  return host.where;
}
/* the folder of the item from the project's root folder, as the page opens its files by */
function projectFolderOf({ root, file, at = '' }: { root: string; file: string; at?: string }): string {
  const base = `${slashed(root).replace(/\/$/, '')}/`;
  const folder = `${slashed(folderOf(file))}/`;
  const below = folder.toLowerCase().startsWith(base.toLowerCase()) ? folder.slice(base.length, -1) : '';
  return [at, below].filter(Boolean).join('/');
}
const isOn = async (host: ToolServiceHost, key: string): Promise<boolean> => {
  const said = await host.setting(key);
  return said !== false && said !== 'false';
};
async function serverOf(host: ToolServiceHost): Promise<{ server: Server; token: string }> {
  const address = serverNamed(await host.setting(SETTING.server));
  const token = await host.secret(SETTING.token);
  if (!token) {
    throw new Error(NO_TOKEN);
  }
  return { server: serverAt(host.io(declared), address, token), token };
}
/* whether something is there, in its own words or in those it is refused with */
const checked = async (ask: () => Promise<string>): Promise<Checked> => {
  try {
    return { ok: true, said: await ask() };
  } catch (error) {
    return { ok: false, said: error instanceof Error ? error.message : String(error) };
  }
};

const check: ToolCall<Record<string, never>, Setup> = {
  title: 'Look what an analysis needs',
  arguments: args(),
  async run(_, host) {
    if (!host.where || !host.offered.processes) {
      const none = { ok: false, said: NO_PROGRAMS };
      return { programs: false, sdk: none, scanner: none, server: { ...none, address: '' }, token: none };
    }
    const { root, file } = host.where;
    const io = host.io(declared);
    const named = await checked(async () => serverNamed(await host.setting(SETTING.server)));
    const [sdk, scanner, server] = await Promise.all([
      checked(async () => {
        const own = await sdkOf(host, declared);
        const ran = await io.run(own.command, ['--version'], { root, cwd: folderOf(file), ...own.within });
        const version = ran.out.trim();
        if (ran.code || !version) {
          throw new Error(
            'dotnet cannot be found: install the .NET SDK, or name where it is in Settings > Tools > .NET.',
          );
        }
        return `.NET SDK ${version}`;
      }),
      checked(async () => scannerSaid(io, await scannerOf(io, await host.setting(SETTING.scanner)), root)),
      named.ok ? checked(() => serverSaid(io, named.said)) : named,
    ]);
    const token = await checked(async () => {
      const asked = await serverOf(host);
      if (!server.ok) {
        return 'Set, and looked at once SonarQube answers';
      }
      const { valid } = await asked.server.get<{ valid?: boolean }>('authentication/validate');
      if (!valid) {
        throw new Error(TOKEN_REFUSED);
      }
      return 'SonarQube takes the token';
    });
    return { programs: true, sdk, scanner, server: { ...server, address: named.ok ? named.said : '' }, token };
  },
};

const install: ToolCall<Record<string, never>, { said: string }> = {
  title: 'Install the SonarScanner for .NET',
  arguments: args(),
  async run(_, host) {
    const { root } = placeOf(host);
    const sdk = await sdkOf(host, declared);
    const ran = await sdk.io.run(sdk.command, ['tool', 'install', '--global', 'dotnet-sonarscanner'], {
      root,
      timeoutMs: 5 * 60_000,
      ...sdk.within,
    });
    if (ran.code) {
      throw new Error(`The scanner was not installed: ${(ran.err || ran.out).trim().split(/\r?\n/)[0] ?? ''}`);
    }
    return { said: scannerInstalled };
  },
};
const scannerInstalled = 'The SonarScanner for .NET is installed.';

const state: ToolCall<{ has?: string }, State> = {
  title: 'The last analysis',
  looked: true,
  arguments: args({
    has: {
      type: 'string',
      description: 'When the report was made that the page has already, which is then not sent again.',
      maxLength: 40,
    },
  }),
  async run({ has }, host) {
    const own = running?.key === keyOf(host) ? running : undefined;
    const report = await keptReport(host);
    const isKnown = !!report && report.at === has;
    return {
      report: isKnown ? null : report,
      ...(isKnown ? { same: true as const } : {}),
      progress: own?.progress ?? null,
      lines: own?.lines.slice(-SHOWN_LINES) ?? [],
      written: own?.written ?? 0,
      tests: await isOn(host, SETTING.tests),
      coverage: await isOn(host, SETTING.coverage),
    };
  },
};

/* refused while an analysis runs, this one or another */
function refuseSecond(host: ToolServiceHost): void {
  if (running) {
    throw new Error(
      running.key === keyOf(host)
        ? 'The analysis runs already.'
        : 'Another analysis runs: wait until it is done, or stop it.',
    );
  }
}

/* a report with what is new in it since the one before, and how much of that one is gone */
function sinceThen(report: AnalysisReport, before: AnalysisReport | null): AnalysisReport {
  if (!before || before.key !== report.key || before.server !== report.server) {
    return report;
  }
  const had = new Set(before.findings.map(one => one.key));
  const has = new Set(report.findings.map(one => one.key));
  return {
    ...report,
    findings: report.findings.map(one => (had.has(one.key) ? one : { ...one, isNew: true as const })),
    fixed: before.findings.filter(one => !has.has(one.key)).length,
  };
}

const run: ToolCall<{ tests?: boolean; coverage?: boolean; configuration?: string }, Analysed> = {
  title: 'Analyse the code',
  arguments: args({
    tests: { type: 'boolean', description: 'Whether the tests run too; where not given, as the settings say.' },
    coverage: {
      type: 'boolean',
      description: 'Whether the code coverage of the tests is measured; where not given, as the settings say.',
    },
    configuration: {
      type: 'string',
      description:
        'The build type to build in, as Debug or Release; where none is given, the default of the .NET settings.',
      minLength: 1,
      maxLength: 60,
    },
  }),
  async run(asked, host) {
    const { root, file, at } = placeOf(host);
    refuseSecond(host);
    const io = host.io(declared);
    const startedAt = Date.now();
    const { server, token } = await serverOf(host);
    /* asked again, as another may have started while the settings were read */
    refuseSecond(host);
    const own: Running = {
      key: keyOf(host),
      stop: () => undefined,
      progress: { step: 'begin', steps: ['begin'], startedAt },
      lines: [],
      written: 0,
    };
    running = own;
    return consoled(host, { key: 'analysis', label: 'Analysis' }, async output => {
      own.stop = () => void stopConsoled(host, output.id);
      const runner = new Runner(io, token, output, line => {
        own.lines.push(line);
        own.written++;
        if (own.lines.length > 2 * SHOWN_LINES) {
          own.lines = own.lines.slice(-SHOWN_LINES);
        }
      });
      let step: Step = 'begin';
      const failed = (why: string, errors: readonly BuildDiagnostic[] = []): Analysed => {
        output.write(why, true);
        return { report: null, failed: { step, why, errors } };
      };
      try {
        const folder = folderOf(file);
        const [sdk, scanner, version, configuration, exclusions, before] = await Promise.all([
          sdkOf(host, declared),
          scannerOf(io, await host.setting(SETTING.scanner)),
          serverSaid(io, server.address),
          configurationOf(host, asked.configuration),
          host.setting(SETTING.exclusions),
          keptReport(host),
        ]);
        const tested = asked.tests ?? (await isOn(host, SETTING.tests));
        const covered = tested && (asked.coverage ?? (await isOn(host, SETTING.coverage)));
        const targets = tested ? await testTargets(io, file, root) : [];
        const steps: Step[] = ['begin', 'build', ...(targets.length ? (['test'] as const) : []), 'end', 'wait', 'read'];
        const enter = (next: Step): void => {
          step = next;
          own.progress = { step, steps, startedAt };
          host.push(PROGRESS, { item: host.item, progress: own.progress } satisfies ProgressTold);
        };
        const notes: string[] = [];
        if (tested && !targets.length) {
          notes.push('No tests were run: no project of tests is part of this, or references it.');
        }
        const key = `plicea-${host.item}`;
        const name = nameOf(file).replace(/\.\w+$/, '');
        const results = joined(folder, 'TestResults', `plicea-${newShortGuid()}`);

        enter('begin');
        const scanning = {
          root,
          cwd: folder,
          env: { ...sdk.within.env, ...tokenIn(token) },
          /* the scanner starts dotnet in turn */
          path: [...(sdk.within.path ?? []), ...scanner.path],
        };
        const begun = await runner.run(
          scanner.command,
          beginWords({
            key,
            name,
            server: server.address,
            folder,
            exclusions: typeof exclusions === 'string' ? exclusions : '',
            coverage: covered,
            ...(targets.length ? { results: slashed(results) } : {}),
          }),
          scanning,
        );
        if (runner.isStopped()) {
          return { report: null, stopped: true };
        }
        if (begun.code) {
          return failed(`The scanner did not start: ${scannerRefusal(begun.lines)}`);
        }

        enter('build');
        const within = withinOf(sdk, root, folder);
        /* the item, and the projects of tests that are no part of it */
        for (const target of new Set([file, ...targets])) {
          const built = await runner.run(sdk.command, buildWords(target, configuration), within);
          if (runner.isStopped()) {
            return { report: null, stopped: true };
          }
          if (built.code) {
            const errors = buildErrors(built.lines, folder);
            return failed(
              errors.length
                ? `The code does not compile: ${errors.length === 1 ? 'an error' : `${errors.length} errors`}.`
                : `The build failed: ${built.lines.at(-1) ?? ''}`,
              errors,
            );
          }
        }

        let tests: TestResult[] | undefined;
        if (targets.length) {
          enter('test');
          let isBare = false;
          for (const target of targets) {
            const ran = await runner.run(sdk.command, testWords(target, configuration, results, covered), within);
            if (runner.isStopped()) {
              return { report: null, stopped: true };
            }
            isBare ||= ran.lines.some(line => line.includes("'XPlat Code Coverage'"));
          }
          tests = await resultsIn(io, results);
          if (!tests.length) {
            notes.push('The tests left no results: look at the output of the analysis.');
          }
          if (isBare) {
            notes.push(
              'The coverage is not measured of every project of tests: add the package coverlet.collector to those without it.',
            );
          }
        }

        enter('end');
        const sent = await runner.run(scanner.command, ['end'], scanning);
        if (runner.isStopped()) {
          return { report: null, stopped: true };
        }
        if (sent.code) {
          return failed(`The scanner sent nothing: ${scannerRefusal(sent.lines)}`);
        }

        enter('wait');
        const warned = await taken(server, await taskOf(io, folder), () => runner.isStopped());
        if (runner.isStopped()) {
          return { report: null, stopped: true };
        }
        enter('read');
        const read = await readProject(server, key);
        const report = sinceThen(
          {
            ...read,
            at: new Date().toISOString(),
            took: Date.now() - startedAt,
            address: `${server.address}/dashboard?id=${encodeURIComponent(key)}`,
            key,
            server: version,
            configuration,
            folder: projectFolderOf({ root, file, ...(at ? { at } : {}) }),
            ...(tests ? { tests } : {}),
            covered: covered && !!targets.length,
            /* the history of git is not read, so that there is none is nothing to say */
            notes: [...notes, ...warned.filter(one => !one.includes('SCM provider'))],
          },
          before,
        );
        await keepReport(host, report);
        output.write(`The analysis is done: ${report.findings.length} findings.`);
        return { report };
      } catch (error) {
        return failed(error instanceof Error ? error.message : String(error));
      } finally {
        running = undefined;
        host.push(DONE, { item: host.item } satisfies DoneTold);
      }
    });
  },
  agent: {
    description:
      'Analyses the .NET code of a solution or project the Analysis was added to with SonarQube: builds it, runs its tests with their code coverage unless told not to, and says what was found and what to do first. It takes from half a minute to many minutes. sonar_findings lists the findings afterwards.',
    meta: {
      title: 'Analyse the code',
      effect: { does: 'changes' },
      when: 'Use it to find out the quality of the code, or after a change to see whether the findings are gone.',
      examples: [{}, { tests: false }],
    },
    said: answer =>
      answer.report
        ? reportSaid(answer.report)
        : answer.failed
          ? `The analysis failed while ${answer.failed.step === 'build' ? 'building' : 'at the step ' + answer.failed.step}: ${answer.failed.why}${answer.failed.errors
              .slice(0, 20)
              .map(one => `\n- ${one.file ?? ''}${one.line ? `:${one.line}` : ''} ${one.code}: ${one.message}`)
              .join('')}`
          : 'The analysis was stopped.',
  },
};

const stop: ToolCall<Record<string, never>, { stopped: boolean }> = {
  title: 'Stop the analysis',
  arguments: args(),
  run(_, host) {
    if (running?.key !== keyOf(host)) {
      return { stopped: false };
    }
    running.stop();
    return { stopped: true };
  },
};

/* the report in words, for the agent */
function reportSaid(report: AnalysisReport): string {
  const counts = countedBy(report.findings, one => one.severity);
  const { totals, tests } = report;
  const failed = tests?.filter(one => one.outcome === 'failed').length ?? 0;
  return [
    `Analysed on ${report.at} by ${report.server}, in ${tookSaid(report.took)}.`,
    `Quality gate: ${report.gate.status}${report.gate.conditions
      .filter(one => !one.ok)
      .map(one => `; ${one.metric} is ${one.actual}, needed ${one.needed}`)
      .join('')}.`,
    `Findings: ${report.found}${report.found ? ` (${SEVERITIES.flatMap(one => (counts.get(one) ? [`${counts.get(one)} ${SEVERITY_SAID[one].toLowerCase()}`] : [])).join(', ')})` : ''}${report.fixed === undefined ? '' : `; ${report.findings.filter(one => one.isNew).length} new and ${report.fixed} gone since the analysis before`}.`,
    `Code: ${totals.lines} lines in ${report.files.length} files, ${percentSaid(totals.duplication)} duplicated, and about ${minutesSaid(effortIn(report.findings))} to put every finding right.`,
    tests ? `Tests: ${tests.length} ran, ${failed} failed.` : 'The tests were not run.',
    totals.coverage === undefined
      ? ''
      : `Coverage: ${percentSaid(totals.coverage)}, ${totals.uncovered ?? 0} lines run in no test.`,
    ...report.notes.map(one => `Note: ${one}`),
    'What to do first:',
    ...toDo(report).map(one => `- ${one.says}: ${one.why}`),
  ]
    .filter(Boolean)
    .join('\n');
}

const summary: ToolCall<Record<string, never>, AnalysisReport> = {
  title: 'The last analysis in short',
  arguments: args(),
  async run(_, host) {
    const report = await keptReport(host);
    if (!report) {
      throw new Error(NO_REPORT);
    }
    return report;
  },
  agent: {
    description:
      'Says what the last SonarQube analysis of a solution or project came to: the quality gate, how many findings of each severity, the tests, the coverage and what to do first. It runs nothing.',
    meta: { title: 'Read the last analysis', effect: { does: 'reads' } },
    said: reportSaid,
  },
};

interface FindingsAsked {
  text?: string;
  severities?: FindingSeverity[];
  qualities?: Quality[];
  rule?: string;
  path?: string;
  only_new?: boolean;
  most?: number;
}
const findings: ToolCall<FindingsAsked, { report: AnalysisReport; asked: FindingsAsked }> = {
  title: 'The findings of the last analysis',
  arguments: args({
    text: { type: 'string', description: 'Words that are all in the finding, its rule or its file.', maxLength: 200 },
    severities: {
      type: 'array',
      description: 'The severities to list; every one where none is given.',
      items: { type: 'string', enum: [...SEVERITIES] },
      maxItems: 5,
    },
    qualities: {
      type: 'array',
      description: 'What the findings are about; everything where none is given.',
      items: { type: 'string', enum: [...QUALITIES] },
      maxItems: 4,
    },
    rule: { type: 'string', description: 'The key of a rule, as csharpsquid:S1118.', maxLength: 200 },
    path: {
      type: 'string',
      description: 'A file or folder, from the folder of the solution or project, as the findings name it.',
      maxLength: 500,
    },
    only_new: { type: 'boolean', description: 'Only what the analysis before did not find.' },
    most: { type: 'integer', description: 'How many to list at most; 50 where not given.', minimum: 1, maximum: 200 },
  }),
  async run(asked, host) {
    const report = await keptReport(host);
    if (!report) {
      throw new Error(NO_REPORT);
    }
    return { report, asked };
  },
  agent: {
    description:
      'Lists the findings of the last SonarQube analysis of a solution or project, the worst first, each with its file, line, severity and rule, narrowed by severity, quality, rule, file or words.',
    meta: {
      title: 'List the findings',
      effect: { does: 'reads' },
      when: 'Use it to find what to fix. sonar_rule says how a rule is put right.',
      examples: [{ severities: ['blocker', 'high'] }, { path: 'src/Metering' }],
    },
    said: ({ report, asked }) => {
      const all = ordered(
        filtered(report, {
          ...(asked.text ? { text: asked.text } : {}),
          ...(asked.severities ? { severities: asked.severities } : {}),
          ...(asked.qualities ? { qualities: asked.qualities } : {}),
          ...(asked.rule ? { rules: [asked.rule] } : {}),
          ...(asked.path ? { path: asked.path.replace(/\/$/, '') } : {}),
          ...(asked.only_new ? { onlyNew: true } : {}),
        }),
        'severity',
      );
      const listed = all.slice(0, asked.most ?? 50);
      return all.length
        ? `${all.length} findings${listed.length < all.length ? `, of which the first ${listed.length}` : ''}:\n${findingsSaid(report, listed, report.folder)}`
        : 'No finding of the last analysis fits.';
    },
  },
};

const coverage: ToolCall<{ path?: string; most?: number }, { report: AnalysisReport; path: string; most: number }> = {
  title: 'The files the tests cover least',
  arguments: args({
    path: { type: 'string', description: 'A folder to look below, from the folder of the item.', maxLength: 500 },
    most: { type: 'integer', description: 'How many files to list; 20 where not given.', minimum: 1, maximum: 200 },
  }),
  async run({ path = '', most = 20 }, host) {
    const report = await keptReport(host);
    if (!report) {
      throw new Error(NO_REPORT);
    }
    return { report, path: path.replace(/\/$/, ''), most };
  },
  agent: {
    description:
      'Lists the files with the most lines that run in no test, by the last SonarQube analysis of a solution or project.',
    meta: {
      title: 'List what the tests do not cover',
      effect: { does: 'reads' },
      when: 'Use it to choose what to write tests for.',
    },
    said: ({ report, path, most }) => {
      if (report.totals.coverage === undefined) {
        return 'The last analysis measured no coverage.';
      }
      const files = leastCovered(report.files.filter(one => !path || one.path.startsWith(`${path}/`)));
      return `Coverage: ${percentSaid(report.totals.coverage)}.\n${files
        .slice(0, most)
        .map(
          one =>
            `- ${report.folder ? `${report.folder}/` : ''}${one.path}: ${one.uncovered} of ${one.toCover} lines run in no test (${percentSaid(one.coverage ?? 0)} covered)`,
        )
        .join('\n')}`;
    },
  },
};

const rule: ToolCall<{ key: string }, RuleExplained> = {
  title: 'A rule explained',
  looked: true,
  arguments: args(
    {
      key: { type: 'string', description: 'The key of the rule, as csharpsquid:S1118.', minLength: 1, maxLength: 200 },
    },
    ['key'],
  ),
  async run({ key }, host) {
    placeOf(host);
    const { server } = await serverOf(host);
    return ruleOf((await server.get<{ rule: SonarRule }>('rules/show', { key })).rule);
  },
  agent: {
    description: 'Explains a rule of SonarQube: why it matters and how a finding of it is put right, with examples.',
    meta: { title: 'Explain a rule', effect: { does: 'reads' }, examples: [{ key: 'csharpsquid:S1118' }] },
    said: answer =>
      `${answer.key}: ${answer.name}\n${answer.sections
        .map(
          one =>
            `${one.title}\n${one.blocks.map(block => (block.kind === 'item' ? `- ${block.text}` : block.text)).join('\n')}`,
        )
        .join('\n\n')}`,
  },
};

const PATH = {
  type: 'string',
  description: 'The file, from the folder of the item.',
  minLength: 1,
  maxLength: 1000,
} as const;
/** Lines of a file as it is now. */
export interface SourceLines {
  readonly from: number;
  readonly lines: readonly string[];
}
const AROUND = 4;
const source: ToolCall<{ path: string; line: number }, SourceLines> = {
  title: 'The code of a finding',
  looked: true,
  arguments: args({ path: PATH, line: { type: 'integer', description: 'The line it is at.', minimum: 1 } }, [
    'path',
    'line',
  ]),
  async run({ path, line }, host) {
    const { file } = placeOf(host);
    const parts = path.split('/');
    if (parts.some(part => part === '..' || /[\\:]/.test(part))) {
      throw new Error(`${path} is no file of this.`);
    }
    const text = new TextDecoder().decode(await host.io(declared).files.read(joined(folderOf(file), ...parts)));
    const from = Math.max(1, line - AROUND);
    return { from, lines: text.split(/\r?\n/).slice(from - 1, line + AROUND) };
  },
};
const uncovered: ToolCall<{ path: string }, { lines: ReadonlyArray<readonly [from: number, to: number]> }> = {
  title: 'The lines no test runs',
  looked: true,
  arguments: args({ path: PATH }, ['path']),
  async run({ path }, host) {
    placeOf(host);
    const { server } = await serverOf(host);
    const said = await server.get<{ sources: ReadonlyArray<{ line: number; lineHits?: number }> }>('sources/lines', {
      key: `plicea-${host.item}:${path}`,
    });
    const ranges: Array<[number, number]> = [];
    let isOpen = false;
    for (const { line, lineHits } of said.sources) {
      if (lineHits === undefined) {
        /* a line without code, as a comment, neither starts a range nor ends one */
        continue;
      }
      const last = ranges.at(-1);
      if (lineHits > 0) {
        isOpen = false;
      } else if (isOpen && last) {
        last[1] = line;
      } else {
        ranges.push([line, line]);
        isOpen = true;
      }
    }
    return { lines: ranges };
  },
};

export const calls = {
  check,
  install,
  state,
  run,
  stop,
  summary,
  findings,
  coverage,
  rule,
  source,
  uncovered,
  ...consoleCalls('the analysis'),
} satisfies ToolCalls;
