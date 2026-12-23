/* A SonarQube server and the .NET programs of an analysis as a test's program meets them, so that a walk needs neither
   (test/e2e/net-analysis.mjs): what SonarQube Community Build answered of the Grid Loss Explorer with a few classes
   added that are worth a remark, given again over http on this computer, and a dotnet and a dotnet-sonarscanner that
   are scripts of a shell. */
import { createServer } from 'node:http';
import { chmod, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export const TOKEN = 'the-token-of-the-walk';

const RULES = [
  ['csharpsquid:S2245', 'Pseudorandom number generators (PRNGs) should not be used in security contexts'],
  ['external_roslyn:CA1850', "Prefer static 'HashData' method over 'ComputeHash'"],
  ['external_roslyn:CA1816', 'Dispose methods should call SuppressFinalize'],
  ['external_roslyn:CS0414', 'Field is assigned but its value is never used'],
  ['csharpsquid:S4790', 'Weak hashing algorithms should not be used'],
  ['csharpsquid:S1244', 'Floating point numbers should not be tested for equality'],
  ['csharpsquid:S1764', 'Identical expressions should not be used on both sides of operators'],
  ['external_roslyn:CS1718', 'Comparison made to same variable'],
  ['external_roslyn:CA1829', 'Use Length/Count property instead of Count() when available'],
  ['csharpsquid:S2930', '"IDisposables" should be disposed'],
  ['csharpsquid:S4036', 'OS commands should not rely on PATH resolution'],
  ['csharpsquid:S3168', '"async" methods should not return "void"'],
  ['csharpsquid:S2068', 'Credentials should not be hard-coded'],
  ['external_roslyn:xUnit1004', 'Test methods should not be skipped'],
  ['external_roslyn:CA1822', 'Mark members as static'],
  ['external_roslyn:CS8600', 'Converting null literal or possible null value to non-nullable type.'],
];
/* rule, file, line, effort, quality, severity, message, tags */
const FINDINGS = [
  [
    'external_roslyn:CS0414',
    'src/Atlas.Grid/Billing/TariffCalculator.cs',
    9,
    '0min',
    'MAINTAINABILITY',
    'MEDIUM',
    "The field 'TariffCalculator.unused' is assigned but its value is never used",
    [],
  ],
  [
    'csharpsquid:S2068',
    'src/Atlas.Grid/Billing/TariffCalculator.cs',
    10,
    '30min',
    'SECURITY',
    'MEDIUM',
    '"password" detected here, make sure this is not a hard-coded credential.',
    ['cwe', 'secret', 'former-hotspot'],
  ],
  [
    'external_roslyn:CA1822',
    'src/Atlas.Grid/Billing/TariffCalculator.cs',
    13,
    '0min',
    'MAINTAINABILITY',
    'INFO',
    "Member 'PriceOf' does not access instance data and can be marked as static",
    [],
  ],
  [
    'csharpsquid:S1244',
    'src/Atlas.Grid/Billing/TariffCalculator.cs',
    64,
    '5min',
    'RELIABILITY',
    'MEDIUM',
    'Do not check floating point equality with exact values, use a range instead.',
    [],
  ],
  [
    'external_roslyn:CA1822',
    'src/Atlas.Grid/Billing/TariffCalculator.cs',
    71,
    '0min',
    'MAINTAINABILITY',
    'INFO',
    "Member 'Sign' does not access instance data and can be marked as static",
    [],
  ],
  [
    'csharpsquid:S4790',
    'src/Atlas.Grid/Billing/TariffCalculator.cs',
    73,
    '30min',
    'SECURITY',
    'HIGH',
    'Use a stronger hashing algorithm.',
    ['cwe', 'cryptography', 'former-hotspot'],
  ],
  [
    'external_roslyn:CA1850',
    'src/Atlas.Grid/Billing/TariffCalculator.cs',
    74,
    '0min',
    'MAINTAINABILITY',
    'INFO',
    "Prefer static 'System.Security.Cryptography.MD5.HashData' method over 'ComputeHash'",
    [],
  ],
  [
    'external_roslyn:CA1822',
    'src/Atlas.Grid/Billing/TariffCalculator.cs',
    77,
    '0min',
    'MAINTAINABILITY',
    'INFO',
    "Member 'InvoiceNumber' does not access instance data and can be marked as static",
    [],
  ],
  [
    'csharpsquid:S2245',
    'src/Atlas.Grid/Billing/TariffCalculator.cs',
    79,
    '10min',
    'SECURITY',
    'MEDIUM',
    'Use a cryptographically strong random number generator.',
    ['cwe', 'cryptography', 'former-hotspot'],
  ],
  [
    'external_roslyn:CA1816',
    'src/Atlas.Grid/Export/CsvWriter.cs',
    18,
    '0min',
    'MAINTAINABILITY',
    'INFO',
    "Change CsvWriter.Dispose() to call GC.SuppressFinalize(object). This will prevent derived types that introduce a finalizer from needing to re-implement 'IDisposable' to call it.",
    [],
  ],
  [
    'external_roslyn:CA1822',
    'src/Atlas.Grid/Export/CsvWriter.cs',
    23,
    '0min',
    'MAINTAINABILITY',
    'INFO',
    "Member 'Unused' does not access instance data and can be marked as static",
    [],
  ],
  [
    'external_roslyn:CA1822',
    'src/Atlas.Grid/Export/LoadExport.cs',
    5,
    '0min',
    'MAINTAINABILITY',
    'INFO',
    "Member 'Peak' does not access instance data and can be marked as static",
    [],
  ],
  [
    'external_roslyn:CA1822',
    'src/Atlas.Grid/Export/LoadExport.cs',
    20,
    '0min',
    'MAINTAINABILITY',
    'INFO',
    "Member 'Smooth' does not access instance data and can be marked as static",
    [],
  ],
  [
    'external_roslyn:CA1822',
    'src/Atlas.Grid/Export/LoadExport.cs',
    43,
    '0min',
    'MAINTAINABILITY',
    'INFO',
    "Member 'Describe' does not access instance data and can be marked as static",
    [],
  ],
  [
    'external_roslyn:CA1822',
    'src/Atlas.Grid/Export/LoadExport.cs',
    48,
    '0min',
    'MAINTAINABILITY',
    'INFO',
    "Member 'DaysOf' does not access instance data and can be marked as static",
    [],
  ],
  [
    'external_roslyn:CA1822',
    'src/Atlas.Grid/Forecast/LoadForecast.cs',
    5,
    '0min',
    'MAINTAINABILITY',
    'INFO',
    "Member 'Peak' does not access instance data and can be marked as static",
    [],
  ],
  [
    'external_roslyn:CA1822',
    'src/Atlas.Grid/Forecast/LoadForecast.cs',
    20,
    '0min',
    'MAINTAINABILITY',
    'INFO',
    "Member 'Smooth' does not access instance data and can be marked as static",
    [],
  ],
  [
    'external_roslyn:CA1822',
    'src/Atlas.Grid/Forecast/LoadForecast.cs',
    43,
    '0min',
    'MAINTAINABILITY',
    'INFO',
    "Member 'Describe' does not access instance data and can be marked as static",
    [],
  ],
  [
    'external_roslyn:CA1822',
    'src/Atlas.Grid/Forecast/LoadForecast.cs',
    48,
    '0min',
    'MAINTAINABILITY',
    'INFO',
    "Member 'DaysOf' does not access instance data and can be marked as static",
    [],
  ],
  [
    'external_roslyn:CA1822',
    'src/Atlas.Grid/Import/ReadingImporter.cs',
    9,
    '0min',
    'MAINTAINABILITY',
    'INFO',
    "Member 'Import' does not access instance data and can be marked as static",
    [],
  ],
  [
    'csharpsquid:S2930',
    'src/Atlas.Grid/Import/ReadingImporter.cs',
    14,
    '10min',
    'RELIABILITY',
    'BLOCKER',
    "Dispose 'stream' when it is no longer needed.",
    ['cwe', 'denial-of-service'],
  ],
  [
    'external_roslyn:CS8600',
    'src/Atlas.Grid/Import/ReadingImporter.cs',
    15,
    '0min',
    'MAINTAINABILITY',
    'MEDIUM',
    'Converting null literal or possible null value to non-nullable type.',
    [],
  ],
  [
    'external_roslyn:CS8600',
    'src/Atlas.Grid/Import/ReadingImporter.cs',
    16,
    '0min',
    'MAINTAINABILITY',
    'MEDIUM',
    'Converting null literal or possible null value to non-nullable type.',
    [],
  ],
  [
    'external_roslyn:CA1822',
    'src/Atlas.Grid/Import/ReadingImporter.cs',
    34,
    '0min',
    'MAINTAINABILITY',
    'INFO',
    "Member 'Convert' does not access instance data and can be marked as static",
    [],
  ],
  [
    'csharpsquid:S4036',
    'src/Atlas.Grid/Import/ReadingImporter.cs',
    36,
    '15min',
    'SECURITY',
    'LOW',
    'Use an absolute path for this command.',
    ['cwe', 'former-hotspot'],
  ],
  [
    'external_roslyn:CA1822',
    'src/Atlas.Grid/Import/ReadingImporter.cs',
    39,
    '0min',
    'MAINTAINABILITY',
    'INFO',
    "Member 'Average' does not access instance data and can be marked as static",
    [],
  ],
  [
    'external_roslyn:CA1829',
    'src/Atlas.Grid/Import/ReadingImporter.cs',
    46,
    '0min',
    'MAINTAINABILITY',
    'INFO',
    'Use the "Count" property instead of Enumerable.Count()',
    [],
  ],
  [
    'external_roslyn:CA1829',
    'src/Atlas.Grid/Import/ReadingImporter.cs',
    46,
    '0min',
    'MAINTAINABILITY',
    'INFO',
    'Use the "Count" property instead of Enumerable.Count()',
    [],
  ],
  [
    'external_roslyn:CA1822',
    'src/Atlas.Grid/Import/ReadingImporter.cs',
    49,
    '0min',
    'MAINTAINABILITY',
    'INFO',
    "Member 'Same' does not access instance data and can be marked as static",
    [],
  ],
  [
    'csharpsquid:S1244',
    'src/Atlas.Grid/Import/ReadingImporter.cs',
    51,
    '5min',
    'RELIABILITY',
    'MEDIUM',
    'Do not check floating point equality with exact values, use a range instead.',
    [],
  ],
  [
    'external_roslyn:CS1718',
    'src/Atlas.Grid/Import/ReadingImporter.cs',
    51,
    '0min',
    'MAINTAINABILITY',
    'MEDIUM',
    'Comparison made to same variable; did you mean to compare something else?',
    [],
  ],
  [
    'csharpsquid:S1764',
    'src/Atlas.Grid/Import/ReadingImporter.cs',
    51,
    '2min',
    'RELIABILITY',
    'MEDIUM',
    "Correct one of the identical expressions on both sides of operator '=='.",
    ['suspicious'],
  ],
  [
    'csharpsquid:S1244',
    'src/Atlas.Grid/Import/ReadingImporter.cs',
    53,
    '5min',
    'RELIABILITY',
    'MEDIUM',
    'Do not check floating point equality with exact values, use a range instead.',
    [],
  ],
  [
    'csharpsquid:S3168',
    'src/Atlas.Grid/Import/ReadingImporter.cs',
    58,
    '15min',
    'RELIABILITY',
    'MEDIUM',
    "Return 'Task' instead.",
    ['multi-threading', 'async-await'],
  ],
  [
    'external_roslyn:CA1822',
    'src/Atlas.Grid/Import/ReadingImporter.cs',
    58,
    '0min',
    'MAINTAINABILITY',
    'INFO',
    "Member 'Refresh' does not access instance data and can be marked as static",
    [],
  ],
  [
    'external_roslyn:xUnit1004',
    'tests/Atlas.Grid.Tests/BillingTests.cs',
    17,
    '0min',
    'MAINTAINABILITY',
    'INFO',
    'Test methods should not be skipped. Remove the Skip property to start running the test again.',
    [],
  ],
];
const MEASURED = [
  'ncloc',
  'complexity',
  'cognitive_complexity',
  'duplicated_lines',
  'coverage',
  'lines_to_cover',
  'uncovered_lines',
];
/* a file with what is measured of it, in the order above */
const FILES = [
  ['src/Atlas.Grid.Desktop/Figures/PowerFormat.cs', 8, 4, 2, null, 0.0, 2, 2],
  ['src/Atlas.Grid.Desktop/Figures/PowerUnit.cs', 6, 0, null, null, null, null, null],
  ['src/Atlas.Grid.Desktop/Forms/FeederForm.cs', 54, 6, 3, null, 0.0, 32, 32],
  ['src/Atlas.Grid.Desktop/Program.cs', 12, 1, null, null, 0.0, 2, 2],
  ['src/Atlas.Grid.Desktop/Samples/SampleFeeders.cs', 10, 1, null, null, 0.0, 1, 1],
  ['src/Atlas.Grid.Viewer/App.xaml.cs', 5, 0, null, null, null, null, null],
  ['src/Atlas.Grid.Viewer/MainWindow.xaml.cs', 32, 6, 2, null, 0.0, 13, 13],
  ['src/Atlas.Grid.Viewer/Rows/SegmentRow.cs', 14, 1, null, null, 0.0, 6, 6],
  ['src/Atlas.Grid.Viewer/Samples/SampleFeeders.cs', 16, 1, null, null, 0.0, 2, 2],
  ['src/Atlas.Grid.Viewer/Verdicts/FeederVerdict.cs', 14, 4, 1, null, 0.0, 3, 3],
  ['src/Atlas.Grid/Billing/TariffCalculator.cs', 76, 18, 26, null, 34.8, 62, 37],
  ['src/Atlas.Grid/Export/CsvWriter.cs', 21, 4, null, null, 0.0, 13, 13],
  ['src/Atlas.Grid/Export/LoadExport.cs', 58, 18, 20, 59, 0.0, 43, 43],
  ['src/Atlas.Grid/Forecast/LoadForecast.cs', 58, 18, 20, 59, 11.3, 43, 40],
  ['src/Atlas.Grid/Import/ReadingImporter.cs', 57, 11, 10, null, 0.0, 44, 44],
  ['src/Atlas.Grid/Losses/ILossModel.cs', 6, 0, null, null, null, null, null],
  ['src/Atlas.Grid/Losses/LineLosses.cs', 10, 2, null, null, 100.0, 5, 0],
  ['src/Atlas.Grid/Losses/LossReport.cs', 16, 2, null, null, 0.0, 11, 11],
  ['src/Atlas.Grid/Losses/ResistiveLossModel.cs', 10, 1, null, null, 100.0, 4, 0],
  ['src/Atlas.Grid/Losses/TemperatureLossModel.cs', 17, 5, 1, null, 66.7, 11, 2],
  ['src/Atlas.Grid/Metering/IMeter.cs', 8, 2, null, null, null, null, null],
  ['src/Atlas.Grid/Metering/Reading.cs', 2, 0, null, null, 100.0, 1, 0],
  ['src/Atlas.Grid/Metering/ReadingQuality.cs', 7, 0, null, null, null, null, null],
  ['src/Atlas.Grid/Metering/ReadingWindow.cs', 16, 4, 1, null, 0.0, 11, 11],
  ['src/Atlas.Grid/Metering/SmartMeter.cs', 18, 7, 2, null, 72.2, 12, 2],
  ['src/Atlas.Grid/Monitoring/Alert.cs', 2, 0, null, null, 100.0, 1, 0],
  ['src/Atlas.Grid/Monitoring/AlertRule.cs', 12, 2, 1, null, 100.0, 4, 0],
  ['src/Atlas.Grid/Monitoring/AlertSeverity.cs', 7, 0, null, null, null, null, null],
  ['src/Atlas.Grid/Monitoring/FeederMonitor.cs', 33, 6, 4, null, 100.0, 21, 0],
  ['src/Atlas.Grid/Monitoring/IAlertSink.cs', 5, 0, null, null, null, null, null],
  ['src/Atlas.Grid/Monitoring/OverloadRule.cs', 13, 6, 1, null, 92.9, 8, 0],
  ['src/Atlas.Grid/Monitoring/VoltageDropRule.cs', 14, 4, 1, null, 0.0, 7, 7],
  ['src/Atlas.Grid/Network/ConductorMaterial.cs', 6, 0, null, null, null, null, null],
  ['src/Atlas.Grid/Network/Feeder.cs', 21, 12, 1, null, 94.4, 16, 1],
  ['src/Atlas.Grid/Network/IGridElement.cs', 5, 1, null, null, null, null, null],
  ['src/Atlas.Grid/Network/Segment.cs', 6, 3, null, null, 100.0, 3, 0],
  ['src/Atlas.Grid/Network/Substation.cs', 18, 5, 1, null, 0.0, 13, 13],
  ['src/Atlas.Grid/Network/Transformer.cs', 5, 1, null, null, 0.0, 2, 2],
  ['src/Atlas.Grid/Network/VoltageLevel.cs', 7, 0, null, null, null, null, null],
  ['src/Atlas.Grid/Planning/GrowthForecast.cs', 13, 7, 2, null, 85.7, 9, 1],
  ['src/Atlas.Grid/Planning/IFeederRepository.cs', 7, 1, null, null, null, null, null],
  ['src/Atlas.Grid/Planning/ILoadForecast.cs', 5, 0, null, null, null, null, null],
  ['src/Atlas.Grid/Planning/InMemoryFeederRepository.cs', 13, 3, null, null, 85.7, 7, 1],
  ['src/Atlas.Grid/Planning/Season.cs', 8, 0, null, null, null, null, null],
  ['src/Atlas.Grid/Planning/UpgradePlan.cs', 2, 0, null, null, 100.0, 1, 0],
  ['src/Atlas.Grid/Planning/UpgradePlanner.cs', 22, 4, 4, null, 91.3, 15, 1],
  ['tests/Atlas.Grid.Tests/BillingTests.cs', null, null, null, null, null, null, null],
  ['tests/Atlas.Grid.Tests/Losses/LineLossesTests.cs', null, null, null, null, null, null, null],
  ['tests/Atlas.Grid.Tests/Losses/TemperatureLossModelTests.cs', null, null, null, null, null, null, null],
  ['tests/Atlas.Grid.Tests/Monitoring/FeederMonitorTests.cs', null, null, null, null, null, null, null],
  ['tests/Atlas.Grid.Tests/Network/FeederTests.cs', null, null, null, null, null, null, null],
  ['tests/Atlas.Grid.Tests/Planning/UpgradePlannerTests.cs', null, null, null, null, null, null, null],
];
const TOTALS = {
  coverage: '31.5',
  complexity: '171',
  reliability_rating: '5.0',
  duplicated_lines_density: '11.4',
  uncovered_lines: '290',
  security_rating: '4.0',
  ncloc: '775',
  security_review_rating: '1.0',
  sqale_rating: '1.0',
};
/* the analyses before this one, and this one */
const HISTORY = {
  violations: [47, 44, 39, 36],
  ncloc: [702, 731, 768, 775],
  coverage: [22.4, 24.1, 28.9, 31.5],
  duplicated_lines_density: [14.2, 13.9, 11.6, 11.4],
};
const DAYS = ['2026-12-01', '2026-12-08', '2026-12-15', '2026-12-22'];
/* test, milliseconds, outcome */
const TESTS = [
  ['Losses.TemperatureLossModelTests.A_warm_conductor_loses_more', 1.618, 'Passed'],
  ['Losses.LineLossesTests.Three_phases_lose_three_times_one', 0.21, 'Passed'],
  ['Network.FeederTests.The_weakest_segment_limits_the_headroom', 0.404, 'Passed'],
  ['BillingTests.ALoadIsDescribed(level: 10, said: "low")', 0.008, 'Passed'],
  ['BillingTests.AWeekendNightIsCheap', 0.99, 'Passed'],
  [
    'Losses.LineLossesTests.Watts_are_the_square_of_the_current_times_the_resistance(amps: 0, ohms: 2, watts: 0)',
    0.007,
    'Passed',
  ],
  [
    'Losses.LineLossesTests.Watts_are_the_square_of_the_current_times_the_resistance(amps: 10, ohms: 1, watts: 100)',
    0.283,
    'Passed',
  ],
  [
    'Monitoring.FeederMonitorTests.A_reading_near_the_rating_raises_an_alert(amps: 230, severity: Warning)',
    0.059,
    'Passed',
  ],
  ['BillingTests.AHolidayIsCheapAllDay', 3.963, 'Failed'],
  [
    'Monitoring.FeederMonitorTests.A_reading_near_the_rating_raises_an_alert(amps: 260, severity: Critical)',
    6.259,
    'Passed',
  ],
  ['BillingTests.TheNextTariffHolds', 1.0, 'NotExecuted'],
  ['Network.FeederTests.Losses_grow_with_the_square_of_the_current', 1.593, 'Passed'],
  ['Losses.LineLossesTests.A_negative_resistance_is_refused', 8.171, 'Passed'],
  ['BillingTests.ALoadIsDescribed(level: 75, said: "high")', 0.268, 'Passed'],
  ['BillingTests.ALoadIsDescribed(level: 95, said: "critical")', 6.154, 'Passed'],
  ['Network.FeederTests.The_resistance_of_a_feeder_is_that_of_its_segments_together', 0.302, 'Passed'],
  ['Monitoring.FeederMonitorTests.A_missing_reading_raises_nothing', 2.229, 'Passed'],
  [
    'Monitoring.FeederMonitorTests.A_reading_near_the_rating_raises_an_alert(amps: 200, severity: null)',
    0.425,
    'Passed',
  ],
  ['Network.FeederTests.An_empty_feeder_has_no_resistance_and_no_headroom', 2.975, 'Passed'],
  ['Losses.TemperatureLossModelTests.At_twenty_degrees_nothing_is_corrected', 0.129, 'Passed'],
  ['Planning.UpgradePlannerTests.The_plan_is_for_the_first_year_the_weakest_segment_is_overloaded', 11.602, 'Passed'],
  ['Planning.UpgradePlannerTests.A_feeder_nobody_knows_has_no_plan', 0.34, 'Passed'],
  [
    'Losses.LineLossesTests.Watts_are_the_square_of_the_current_times_the_resistance(amps: 100, ohms: 0.5, watts: 5000)',
    0.109,
    'Passed',
  ],
];

const measures = pairs =>
  pairs.filter(([, value]) => value !== null).map(([metric, value]) => ({ metric, value: String(value) }));
const paged = (name, list) => ({ paging: { total: list.length }, [name]: list });
const escaped = text =>
  text.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

/* what is answered under /api, for a project's key; fixed are the rules whose findings are gone */
const answers = (key, fixed) => ({
  'system/status': () => ({ status: 'UP', version: '26.12.0' }),
  'authentication/validate': () => ({ valid: true }),
  'ce/task': () => ({ task: { status: 'SUCCESS', warnings: [] } }),
  'issues/search': () => ({
    ...paged(
      'issues',
      FINDINGS.flatMap(([rule, path, line, effort, softwareQuality, severity, message, tags], at) =>
        fixed.has(rule)
          ? []
          : [
              {
                key: `finding-${at}`,
                rule,
                component: `${key}:${path}`,
                line,
                effort,
                message,
                tags,
                impacts: [{ softwareQuality, severity }],
              },
            ],
      ),
    ),
    rules: RULES.map(([rule, name]) => ({ key: rule, name, langName: 'C#' })),
  }),
  'hotspots/search': () => paged('hotspots', []),
  'measures/component_tree': () =>
    paged(
      'components',
      FILES.map(([path, ...values]) => ({
        path,
        qualifier: path.startsWith('tests/') ? 'UTS' : 'FIL',
        measures: measures(MEASURED.map((metric, at) => [metric, values[at]])),
      })),
    ),
  'measures/component': () => ({ component: { measures: measures(Object.entries(TOTALS)) } }),
  'qualitygates/project_status': () => ({ projectStatus: { status: 'OK', conditions: [] } }),
  'measures/search_history': () => ({
    measures: Object.entries(HISTORY).map(([metric, values]) => ({
      metric,
      history: values.map((value, at) => ({ date: `${DAYS[at]}T09:00:00+0000`, value: String(value) })),
    })),
  }),
  'rules/show': query => ({
    rule: {
      key: query.get('key'),
      name: RULES.find(([rule]) => rule === query.get('key'))?.[1],
      descriptionSections: [
        { key: 'root_cause', content: '<p>It is <em>worth</em> a remark.</p>' },
        { key: 'how_to_fix', content: '<p>Write it another way.</p><pre>return Rate(hour);</pre>' },
      ],
    },
  }),
  'sources/lines': () => ({
    sources: [1, 0, 0, undefined, 0, 1].map((lineHits, at) => ({ line: at + 1, lineHits })),
  }),
});

/** Starts the server; answers its address, the rules whose findings are gone from now on, and how to end it. */
export async function standInSonar() {
  const fixed = new Set();
  const server = createServer((asked, answer) => {
    const { pathname, searchParams } = new URL(asked.url, 'http://localhost');
    const path = pathname.replace('/api/', '');
    const say = (status, said) =>
      answer.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(said));
    if (path !== 'system/status' && asked.headers.authorization !== `Bearer ${TOKEN}`) {
      return say(401, {});
    }
    const key = searchParams.get('components') ?? searchParams.get('component') ?? '';
    const said = answers(key, fixed)[path]?.(searchParams);
    return said ? say(200, said) : say(404, { errors: [{ msg: `no ${path}` }] });
  });
  await new Promise(up => server.listen(0, '127.0.0.1', up));
  return {
    address: `http://127.0.0.1:${server.address().port}`,
    fixed,
    stop: () => new Promise(down => server.close(down)),
  };
}

const failure = `<Output><ErrorInfo><Message>Assert.Equal() Failure: Values are not within 3 decimal places
Expected: 1.5
Actual:   1.2</Message><StackTrace>   at Atlas.Grid.Tests.BillingTests.AHolidayIsCheapAllDay()</StackTrace></ErrorInfo></Output>`;
const trx = `<?xml version="1.0" encoding="utf-8"?>
<TestRun xmlns="http://microsoft.com/schemas/VisualStudio/TeamTest/2010"><Results>
${TESTS.map(
  ([name, ms, outcome], at) =>
    `<UnitTestResult testId="${at}" testName="Atlas.Grid.Tests.${escaped(name)}" duration="00:00:00.${String(Math.round(ms * 10_000)).padStart(7, '0')}" outcome="${outcome}">${outcome === 'Failed' ? failure : ''}</UnitTestResult>`,
).join('\n')}
</Results><TestDefinitions>
${TESTS.map(([name], at) => {
  const [, type, method] = /^([\w.]+)\.(\w+)/.exec(name);
  return `<UnitTest id="${at}"><TestMethod className="Atlas.Grid.Tests.${type}" name="${method}" /></UnitTest>`;
}).join('\n')}
</TestDefinitions></TestRun>
`;

/** Writes the programs, for a system whose shell runs scripts; answers their folder. The scanner says the token it was
    given out loud, as a careless program would; a build fails while the folder holds a file named broken. */
export async function standInPrograms(home) {
  const folder = join(home, 'sonar-stand-in');
  await mkdir(folder, { recursive: true });
  await writeFile(join(folder, 'results.trx'), trx);
  const program = async (name, script) => {
    await writeFile(join(folder, name), `#!/bin/sh\n${script}`);
    await chmod(join(folder, name), 0o755);
  };
  await program(
    'dotnet-sonarscanner',
    `echo "SonarScanner for .NET 11.0.0"
case "$1" in
  begin) echo "Given $SONARQUBE_SCANNER_PARAMS" ;;
  end) mkdir -p .sonarqube/out/.sonar && echo "ceTaskId=task-1" > .sonarqube/out/.sonar/report-task.txt ;;
esac
`,
  );
  await program(
    'dotnet',
    `case "$1" in
  --version) echo "10.0.116" ;;
  build)
    if [ -f "${folder}/broken" ]; then
      echo "$PWD/src/Atlas.Grid/Network/Feeder.cs(12,5): error CS1002: ; expected [$PWD/src/Atlas.Grid/Atlas.Grid.csproj]"
      exit 1
    fi
    echo "Build succeeded." ;;
  test)
    while [ $# -gt 0 ]; do
      if [ "$1" = "--results-directory" ]; then mkdir -p "$2" && cp "${folder}/results.trx" "$2/plicea.trx"; fi
      shift
    done ;;
esac
`,
  );
  return folder;
}
