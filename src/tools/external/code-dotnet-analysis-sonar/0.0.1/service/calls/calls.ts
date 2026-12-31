/* What the Analysis view asks its service, and the agent with it: what is there of what an analysis needs, running one,
   stopping it, the last report, a rule explained, and the lines a finding or a gap in the coverage is at. One analysis
   runs at a time, as two builds of the same code get in each other's way. */
import {
  type AnalysisReport,
  type Checked,
  type FindingSeverity,
  QUALITIES,
  type Quality,
  type RuleExplained,
  SEVERITIES,
  type Setup,
  percentSaid,
} from '../../format/report';
import type { ToolCall, ToolCalls } from '../../../../../../core/platform/service/tool-call';
import { NO_PROGRAMS, NO_REPORT, args, placeOf } from './state';
import { tool as declared } from '../../tool';
import { SETTING, scannerOf, scannerSaid, serverNamed, serverSaid } from '../../settings';
import { sdkOf } from '../../../../../libraries/library-dotnet/0.0.1/public';
import { folderOf, joined } from './local';
import { reportSaid, run, serverOf, state, stop } from './run';
import { TOKEN_REFUSED } from './http';
import { keptReport } from './kept';
import { filtered, findingsSaid, leastCovered, ordered } from '../../format/query';
import { type SonarRule, ruleOf } from '../../format/reading';
import { consoleCalls } from '../../../../../ide/ide-console/0.0.1/public';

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
