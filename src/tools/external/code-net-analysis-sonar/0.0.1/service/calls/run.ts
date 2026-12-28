/* Runs the analysis of a solution with the scanner and the server the settings name. */
import {
  type Analysed,
  NO_TOKEN,
  type Running,
  SHOWN_LINES,
  type State,
  args,
  keyOf,
  placeOf,
  projectFolderOf,
} from './state';
import type { ToolServiceHost } from '../../../../../../core/platform/service/tool-service';
import { type Server, serverAt } from './http';
import { SETTING, scannerOf, serverNamed, serverSaid } from '../../settings';
import { tool as declared } from '../../tool';
import type { ToolCall } from '../../../../../../core/platform/service/tool-call';
import { keepReport, keptReport } from './kept';
import {
  type AnalysisReport,
  DONE,
  type DoneTold,
  PROGRESS,
  type ProgressTold,
  SEVERITIES,
  SEVERITY_SAID,
  type Step,
  minutesSaid,
  percentSaid,
  tookSaid,
} from '../../format/report';
import { consoled, stopConsoled } from '../../../../../ide/ide-console/0.0.1/public';
import {
  Runner,
  beginWords,
  buildErrors,
  buildWords,
  folderOf,
  joined,
  nameOf,
  resultsIn,
  scannerRefusal,
  taskOf,
  testTargets,
  testWords,
  tokenIn,
  withinOf,
} from './local';
import {
  type BuildDiagnostic,
  type TestResult,
  configurationOf,
  sdkOf,
  slashed,
} from '../../../../../libraries/library-dotnet/0.0.1/public';
import { newShortGuid } from '../../../../../../core/platform/ids';
import { readProject, taken } from './source';
import { countedBy, effortIn, toDo } from '../../format/query';

let running: Running | undefined;

/** Ends what runs, as this version of the tool is unloaded. */
export function dispose(): void {
  running?.stop();
}
const isOn = async (host: ToolServiceHost, key: string): Promise<boolean> => {
  const said = await host.setting(key);
  return said !== false && said !== 'false';
};
/* The server the settings name, asked as the token lets it. */
export async function serverOf(host: ToolServiceHost): Promise<{ server: Server; token: string }> {
  const address = serverNamed(await host.setting(SETTING.server));
  const token = await host.secret(SETTING.token);
  if (!token) {
    throw new Error(NO_TOKEN);
  }
  return { server: serverAt(host.io(declared), address, token), token };
}

export const state: ToolCall<{ has?: string | undefined }, State> = {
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

export const run: ToolCall<{ tests?: boolean; coverage?: boolean; configuration?: string }, Analysed> = {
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

export const stop: ToolCall<Record<string, never>, { stopped: boolean }> = {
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
export function reportSaid(report: AnalysisReport): string {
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
