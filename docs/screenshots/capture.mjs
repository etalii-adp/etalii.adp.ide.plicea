/* Takes the screenshots of this folder and of the tools' documentation: node docs/screenshots/capture.mjs [image.png ...],
   after npm run build, or node docs/screenshots/capture.mjs --copy. Serves the built pages as the online version of Plicea does, opens each example project from the
   project overview, opens each document and saves the viewport. readme.md says what each image of this folder must show.

   Each image of this folder is copied as well into the docs/ folder of the tools it shows (src/tools/<set>/<tool>/<version>/docs/),
   whose readme.md shows it; the images of TOOL_IMAGES are taken for those folders alone, where the catalogue has no
   image of a tool: the IDE's system tools and the administration portal. The kinds the examples hold none of are made
   in the online version to be shown. test/unit/tool-npm.test.ts holds the copies to this folder's images. Each picture of a tool a
   person finds gets a small one beside it (small.mjs), which the New Project wizard shows. */
import { copyFileSync, mkdirSync, readdirSync } from 'node:fs';
import { versionOf } from '../../scripts/tool-needs.mjs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { chooseNew, expand, row, viewAs } from '../../test/e2e/page.mjs';
import { serve } from '../../test/e2e/serve.mjs';
import { writeSmall } from './small.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const PAGES = join(ROOT, 'dist', 'pages');
const VIEWPORT = { width: 1600, height: 1000 };

/* the docs/ folder of a tool, by the name of its folder */
const TOOLS = join(ROOT, 'src', 'tools');
const docsOf = tool => {
  /* external/github/ holds tools of its own, as docs/tools.md says */
  const set = [...readdirSync(TOOLS), join('external', 'github')].find(one => versionOf(join(TOOLS, one, tool)));
  if (!set) {
    throw new Error(`no tool ${tool} in src/tools`);
  }
  return join(TOOLS, set, tool, versionOf(join(TOOLS, set, tool)), 'docs');
};

/* the row of a name under another of the same name, as a project under the solution that is named after it */
const innerRow = (page, name) => page.locator('#tree .row', { has: page.locator(`.nm:text-is("${name}")`) }).last();
/* closes every document that is open */
/* a chart of a report, selected with a click on its title */
const pressed = async (page, title) => {
  const { x, y, width, height } = await page.locator('#doc .rp-chart text', { hasText: title }).first().boundingBox();
  await page.mouse.click(x + width / 2, y + height / 2);
  await page.locator('#doc .rp-handle').first().waitFor();
};
const closeAll = async page => {
  for (let open = await page.locator('#tabs .tab .x').count(); open > 0; open--) {
    await page.locator('#tabs .tab .x').first().click();
    await page.waitForTimeout(100);
  }
};
/* an item of a context menu, or of the menu it opens */
const menuItem = (page, text) => page.locator('body > .menu .mi, .menu .menu .mi', { hasText: text }).first();
/* a kind the example's solution does not accept yet is accepted, and a new item of it made under a name of its own, and
   opened; what it holds is added to its canvas from the Toolbox */
const made =
  (label, name, holds = []) =>
  async page => {
    const root = row(page, 'Field Service App');
    await root.click({ button: 'right' });
    await menuItem(page, 'Accepted Tools').click();
    await page.keyboard.type(label);
    const exactly = new RegExp(`^\\s*${label}\\s*$`);
    await page.locator('label').filter({ hasText: exactly }).first().click();
    await page.keyboard.press('Escape');
    /* the menu offers it once its acceptance is saved */
    await page.waitForTimeout(1500);
    await root.click({ button: 'right' });
    await menuItem(page, /^New/).hover();
    await page.locator('.menu .menu .mi').filter({ hasText: exactly }).first().click();
    await page.locator('#tabs .on', { hasText: `New ${label.toLowerCase()}` }).waitFor();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type(name);
    await page.keyboard.press('Enter');
    await page.locator('#tabs .on', { hasText: name }).waitFor();
    for (const [kind, called] of holds) {
      await page.locator('#place-right-top').getByText(kind, { exact: true }).first().dblclick();
      const fresh = row(page, `New ${kind.toLowerCase()}`);
      await fresh.click();
      await page.keyboard.press('F2');
      await page.keyboard.press('ControlOrMeta+a');
      await page.keyboard.type(called);
      await page.keyboard.press('Enter');
      await row(page, called).waitFor();
      /* the container is what is chosen again */
      await row(page, name).click();
      await page.waitForTimeout(500);
    }
    if (holds.length > 0) {
      await page.locator('[id$="-fit"]:visible').first().click();
    }
    /* what the IDE said of it has gone */
    await page.waitForTimeout(5000);
  };

/* A file of a kind added to the Documentation of Atlas Platform from the New menu, under a name, with a text: the
   examples keep no JSON, YAML or CSS file of their own. Each text holds one mistake, so what the file's language
   finds in it is underlined and in the Problems. */
const written = (kind, name, text) => async page => {
  await expand(page, 'Atlas Platform');
  await row(page, 'Documentation').click({ button: 'right' });
  await chooseNew(page, kind);
  await page.locator('input:focus').waitFor();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type(name);
  await page.keyboard.press('Enter');
  await row(page, name).dblclick();
  await page.locator('#tabs .on', { hasText: name }).waitFor();
  const field = page.locator('#doc .code textarea');
  await field.waitFor();
  await field.focus();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.insertText(text);
  await page.locator('[data-tw="problems"]').first().click();
  /* what its language found is underlined and listed, and what the IDE said of the new file has gone */
  await page.locator('#doc .code .marks i').first().waitFor();
  await page.waitForTimeout(5000);
};
/* What the language of a query offers behind the first place where this is written, as Ctrl+Space shows it; the query
   stays as it is. */
const offeredAfter = text => async page => {
  const field = page.locator('#doc .code textarea');
  await field.waitFor();
  await field.focus();
  await field.evaluate((area, written) => {
    const at = area.value.indexOf(written) + written.length;
    area.setSelectionRange(at, at);
  }, text);
  await page.keyboard.press('Control+Space');
  await page.locator('body > .code-help.offered [role="option"]').first().waitFor();
};
const JSON_TEXT = `{
  "meter": "E-0042-7781",
  "phase": "L1",
  "interval": 15,
  "readings": [
    { "at": "2026-12-01T00:00:00Z", "kWh": 0.412 },
    { "at": "2026-12-01T00:15:00Z", "kWh": 0.398 },
    { "at": "2026-12-01T00:30:00Z", "kWh": "0.405" }
  ],
  "tariff": { "name": "night", "from": "23:00", "to": "07:00" },
}
`;
const YAML_TEXT = `# The settings of the reading collector
collector:
  name: Reading collector
  interval: 15m
  head-end:
    address: https://head-end.atlas.example
    timeout: 30s
  meters:
    - id: E-0042-7781
      phase: L1
    - id: E-0042-7790
      phase: L2
   retries: 3
`;
const CSS_TEXT = `/* The look of the meter cards of the portal */
:root {
  --card: #16202b;
  --accent: #4aa3ff;
}

.meter-card {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 12px;
  padding: 16px;
  background: var(--card);
  border-radius: 8px;
  color: var(--accent);
}

.meter-card .reading {
  font-size: 28px;
  font-weight: 600;
}
`;

/* per image: the example, the rows to open in the Explorer (the last one is the document, none for the project itself),
   whether that is the row inside another of the same name (inner), the name of its tab where a folder shown as files names its row by its file, the view to switch to where it does not
   open in the one shown, whether it is a map whose base tiles are waited for, whether to fit a diagram wider than the room (and zoom out where Fit leaves it wider), and what to wait for */
const IMAGES = [
  {
    file: 'code-dotnet-solution.png',
    tools: ['code-dotnet-solution', 'library-code-designer', 'library-dotnet', 'library-xml'],
    example: 'Atlas Platform',
    path: ['Applications', 'Grid Loss Explorer'],
    ready: '#doc .tool.net .cd-grid',
  },
  {
    file: 'code-dotnet-project.png',
    tools: ['code-dotnet-project'],
    example: 'Atlas Platform',
    path: ['Applications', 'Grid Loss Explorer', 'src', 'Atlas.Grid.Viewer'],
    ready: '#doc .tool.net .form .fl',
  },
  {
    file: 'code-dotnet-tests-xunit.png',
    tools: ['code-dotnet-tests-xunit'],
    example: 'Atlas Platform',
    path: ['Applications', 'Grid Loss Explorer'],
    view: 'tests',
    ready: '#doc .tool.ct .ct-row.ct-test',
    act: async page => {
      await page.locator('#doc .ct-row.ct-test').nth(4).click();
    },
  },
  {
    file: 'code-dotnet-dependencies.png',
    tools: ['code-dotnet-dependencies', 'library-dependencies'],
    example: 'Atlas Platform',
    path: ['Applications', 'Grid Operator Console'],
    view: 'dependencies',
    ready: '#doc .dp-card',
    act: async page => {
      await page.locator('#dp-options').click();
      await page.locator('.dp-options [data-switch="Journal"] button', { hasText: /^file$/ }).click();
      await page.keyboard.press('Escape');
      await page.locator('#doc .dp-legend-open').click();
      await page.locator('button.tbtn', { hasText: /^Fit$/ }).click();
    },
  },
  {
    file: 'code-nodejs-dependencies.png',
    tools: ['code-nodejs-dependencies'],
    example: 'Atlas Platform',
    path: ['Applications', 'Outage Dashboard'],
    view: 'dependencies',
    ready: '#doc .dp-card',
    act: async page => {
      await page.locator('#dp-options').click();
      await page.locator('.dp-options [data-switch="Outage store"] button', { hasText: /^file$/ }).click();
      await page.keyboard.press('Escape');
      await page.locator('button.tbtn', { hasText: /^Fit$/ }).click();
    },
  },
  {
    file: 'code-python-dependencies.png',
    tools: ['code-python-dependencies'],
    example: 'Atlas Platform',
    path: ['Applications', 'Reading collector'],
    view: 'dependencies',
    ready: '#doc .dp-card',
    act: async page => {
      await page.locator('#dp-options').click();
      await page.locator('.dp-options [data-switch="Command"] button', { hasText: /^demo$/ }).click();
      await page.keyboard.press('Escape');
      await page.locator('button.tbtn', { hasText: /^Fit$/ }).click();
    },
  },
  {
    file: 'code-rust-dependencies.png',
    tools: ['code-rust-dependencies'],
    example: 'Atlas Platform',
    path: ['Applications', 'Smart Meter Hub'],
    view: 'dependencies',
    ready: '#doc .dp-card',
    act: async page => {
      await page.locator('#dp-options').click();
      await page.locator('.dp-options [data-switch="Tariff"] button', { hasText: /^flat$/ }).click();
      await page.keyboard.press('Escape');
      await page.locator('button.tbtn', { hasText: /^Fit$/ }).click();
    },
  },
  {
    file: 'code-dotnet-project-structure.png',
    tools: ['code-dotnet-project-structure', 'library-project-structure'],
    example: 'Atlas Platform',
    path: ['Applications', 'Grid Loss Explorer', 'src', 'Atlas.Grid'],
    inner: true,
    view: 'structure',
    ready: '#doc .ns-el .ns-members',
    act: async page => {
      await page.locator('#doc .ns-el', { hasText: 'AlertRule' }).first().click();
    },
  },
  {
    file: 'code-nodejs-project-structure.png',
    tools: ['code-nodejs-project-structure'],
    example: 'Atlas Platform',
    path: ['Applications', 'Outage Dashboard', 'Packages', 'outage-library'],
    inner: true,
    view: 'structure',
    ready: '#doc .ns-el .ns-members',
    act: async page => {
      await page.locator('#doc .ns-el', { hasText: 'StrictestRule' }).first().click();
    },
  },
  {
    file: 'code-rust-project-structure.png',
    tools: ['code-rust-project-structure'],
    example: 'Atlas Platform',
    path: ['Applications', 'Smart Meter Hub', 'Crates', 'meter-readings'],
    inner: true,
    view: 'structure',
    ready: '#doc .ns-el .ns-members',
    act: async page => {
      await page.locator('#doc .ns-el', { hasText: 'UsageWatch' }).first().click();
    },
  },
  {
    file: 'code-dotnet-run-configurations.png',
    tools: ['code-dotnet-project', 'code-dotnet-solution'],
    example: 'Atlas Platform',
    path: ['Applications', 'Grid Loss Explorer', 'src', 'Atlas.Grid.Viewer'],
    ready: '#doc .tool.net .form .fl',
    act: async page => {
      await page.locator('#w-run').click();
      await page.locator('.menu.runs .mi', { hasText: 'All Configurations' }).click();
      await page.locator('.menu.runs .mhead', { hasText: '.NET tests' }).waitFor();
    },
  },
  {
    file: 'code-nodejs-solution.png',
    logical: true,
    tools: ['code-nodejs-solution', 'library-nodejs'],
    example: 'Atlas Platform',
    path: ['Applications', 'Outage Dashboard', 'atlas-outages'],
    ready: '#doc .tool.nodejs .cd-grid',
  },
  {
    file: 'code-nodejs-project.png',
    logical: true,
    tools: ['code-nodejs-project'],
    example: 'Atlas Platform',
    path: ['Applications', 'Outage Dashboard', 'Packages', 'outage-service'],
    ready: '#doc .tool.nodejs .form .fl',
  },
  {
    file: 'code-nodejs-tests.png',
    logical: true,
    tools: ['code-nodejs-tests'],
    example: 'Atlas Platform',
    path: ['Applications', 'Outage Dashboard', 'atlas-outages'],
    view: 'tests',
    ready: '#doc .tool.ct .ct-row.ct-test',
    act: async page => {
      await page.locator('#doc .ct-row.ct-test').nth(2).click();
    },
  },
  {
    file: 'code-rust-solution.png',
    logical: true,
    tools: ['code-rust-solution', 'library-rust', 'library-toml'],
    example: 'Atlas Platform',
    path: ['Applications', 'Smart Meter Hub', 'atlas-meters'],
    ready: '#doc .tool.rust .cd-links .lnk',
  },
  {
    file: 'code-rust-project.png',
    logical: true,
    tools: ['code-rust-project'],
    example: 'Atlas Platform',
    path: ['Applications', 'Smart Meter Hub', 'Crates', 'meter-service'],
    ready: '#doc .tool.rust .form .fl',
    act: async page => {
      await page.locator('#doc .tab', { hasText: 'Dependencies' }).click();
      await page.locator('#doc .cd-grid').waitFor();
    },
  },
  {
    file: 'code-rust-tests.png',
    logical: true,
    tools: ['code-rust-tests'],
    example: 'Atlas Platform',
    path: ['Applications', 'Smart Meter Hub', 'atlas-meters'],
    view: 'tests',
    ready: '#doc .tool.ct .ct-row.ct-test',
    act: async page => {
      await page.locator('#doc .ct-row.ct-test').nth(1).click();
    },
  },
  {
    file: 'code-python-solution.png',
    tools: ['code-python-solution', 'library-python'],
    example: 'Atlas Platform',
    path: ['Applications', 'Load Forecast Studio'],
    ready: '#doc .cd-links .lnk',
  },
  {
    file: 'code-python-project.png',
    tools: ['code-python-project'],
    example: 'Atlas Platform',
    path: ['Applications', 'Load Forecast Studio', 'applications', 'forecast-studio'],
    ready: '#doc .cd-bar',
    act: async page => {
      await page.locator('#doc .tab', { hasText: 'Dependencies' }).click();
      await page.locator('#doc .cd-grid').waitFor();
    },
  },
  {
    file: 'code-python-tests.png',
    tools: ['code-python-tests'],
    example: 'Atlas Platform',
    path: ['Applications', 'Load Forecast Studio'],
    view: 'tests',
    ready: '#doc .ct-row.ct-test',
    act: async page => {
      await page.locator('#doc .ct-row.ct-test').nth(1).click();
    },
  },
  {
    file: 'prompt-queue.png',
    tools: ['ai-prompt-queue', 'library-markdown', 'library-filter-bar'],
    example: 'Atlas Platform',
    path: ['AI', 'Prompts', 'Next for the agent'],
  },
  {
    file: 'cascading-dependency-graph.png',
    tools: ['knowledge-cascading-dependency-graph'],
    example: 'Atlas Platform',
    path: ['Quality', 'Outage impact'],
  },
  {
    file: 'tension-graph.png',
    tools: ['knowledge-tension-graph'],
    example: 'Atlas Platform',
    path: ['Documentation', 'What the meters may tell'],
  },
  {
    file: 'calendar.png',
    tools: ['knowledge-calendar'],
    example: 'Atlas Platform',
    path: ['Documentation', 'Operations calendar'],
  },
  {
    file: 'values-compass.png',
    tools: ['knowledge-values-compass'],
    example: 'Atlas Platform',
    path: ['Documentation', 'What guides our team'],
  },
  {
    file: 'socio-technical-configuration.png',
    tools: ['knowledge-socio-technical-configuration'],
    example: 'Atlas Platform',
    path: ['Documentation', 'The electric home'],
    ready: '#doc .stc-bn',
    act: async page => {
      await page.locator('#doc .stc-ce', { hasText: 'Room on the street cable' }).first().click();
      await page.locator('#doc .stc-lit').first().waitFor();
    },
  },
  {
    file: 'path-dependency-graph.png',
    tools: ['knowledge-path-dependence'],
    example: 'Atlas Platform',
    path: ['Documentation', 'How keyboards got their keys'],
    view: 'diagram',
    ready: '#doc .pdg:not(.flow) .pdg-door',
    act: async page => {
      await page.locator('#doc .pdg-door[title*="→ Dvorak"]').click();
    },
  },
  {
    file: 'path-dependency-visualization.png',
    tools: ['knowledge-path-dependence'],
    example: 'Atlas Platform',
    path: ['Documentation', 'How keyboards got their keys'],
    view: 'visualization',
    ready: '#doc .pdg.flow',
    act: async page => {
      await page.getByRole('button', { name: 'Fit', exact: true }).click();
    },
  },
  {
    file: 'kanban-board.png',
    tools: ['knowledge-kanban-board'],
    example: 'Atlas Platform',
    path: ['Documentation', 'Smarter meter readings'],
    ready: '#doc .kb-card',
    act: async page => {
      await page.locator('#doc .kb-card', { hasText: 'Take in the readings' }).dblclick({ position: { x: 20, y: 12 } });
      await page.locator('.kb-popup .kb-opened').waitFor();
    },
    /* the popup lies over the tabs, which are closed after */
    undo: page => page.keyboard.press('Escape'),
  },
  {
    file: 'target-audience-personas.png',
    tools: ['knowledge-target-audience-personas'],
    example: 'Atlas Platform',
    path: ['Documentation', 'Who the meter readings are for'],
    ready: '#doc .tap-opinion',
    act: async page => {
      await page.getByRole('button', { name: 'Fit', exact: true }).click();
      await page.locator('#doc .tap-opinion', { hasText: 'Sees a spy in the hall' }).click();
    },
  },
  {
    file: 'sdg-evaluation.png',
    tools: ['knowledge-sdg-evaluation'],
    example: 'Atlas Platform',
    path: ['Documentation', 'Energy resolution and the SDGs'],
    ready: '#doc .sdg-ring .sdg-card',
    act: async page => {
      await page.locator('#doc .sdg-number[data-element="g:7"]').click();
      /* the ring turns to the goal that opens */
      await page.waitForTimeout(900);
    },
  },
  {
    file: 'scribbles.png',
    tools: ['knowledge-scribbles'],
    example: 'Atlas Platform',
    path: ['Documentation', 'Platform sketch'],
  },
  {
    file: 'html-editor.png',
    tools: ['document-html'],
    example: 'Atlas Platform',
    path: ['Documentation', 'Release notes'],
  },
  { file: 'spec-kit.png', tools: ['github-spec-kit'], example: 'Atlas Platform', path: ['Feature specs'] },
  {
    file: 'nato-vector-graphics.png',
    tools: ['data-gis-nvg', 'library-mil-sym', 'library-xsd'],
    map: true,
    example: 'Atlas Platform',
    path: ['Data analysis', 'Map data', 'Outage response'],
    wait: page => page.locator('#doc .gm-point.gm-marked img.gm-mark').nth(5).waitFor({ timeout: 20000 }),
  },
  {
    file: 'technology-radar.png',
    tools: ['gartner-technology-radar'],
    example: 'Smart Charging Strategy',
    path: ['Explore', 'Global technology radar'],
  },
  {
    file: 'ai-agent.png',
    tools: ['ai-agent'],
    example: 'Atlas Platform',
    path: ['AI', 'Agents', 'Outage triage agent'],
  },
  {
    file: 'ai-evaluation-set.png',
    tools: ['ai-evaluation-set'],
    example: 'Atlas Platform',
    path: ['AI', 'Evaluation sets', 'Triage golden set'],
  },
  { file: 'ai-model.png', tools: ['ai-model'], example: 'Atlas Platform', path: ['AI', 'Models', 'Load forecast'] },
  {
    file: 'ai-prompt.png',
    tools: ['ai-prompt'],
    example: 'Atlas Platform',
    path: ['AI', 'Prompts', 'Summarize outage'],
  },
  {
    file: 'map-view.png',
    tools: ['analysis-map', 'library-geo'],
    example: 'Atlas Platform',
    path: ['Data analysis', 'Maps', 'Open outages'],
    map: true,
  },
  {
    file: 'jupyter-notebook.png',
    tools: ['science-computation-jupyter-notebook'],
    example: 'Atlas Platform',
    path: ['Data analysis', 'Notebooks', 'Forecast error analysis'],
  },
  {
    file: 'query.png',
    tools: ['data-query-sql', 'language-sql', 'library-language-query'],
    example: 'Atlas Platform',
    path: ['Data analysis', 'Queries', 'Peak load by feeder'],
    act: offeredAfter('where r.'),
    undo: page => page.keyboard.press('Escape'),
  },
  {
    file: 'graphql-query.png',
    tools: ['data-query-graphql', 'language-graphql'],
    example: 'Atlas Platform',
    path: ['Data analysis', 'Queries', 'Open outages by region'],
    act: offeredAfter('feeder {\n      '),
    undo: page => page.keyboard.press('Escape'),
  },
  {
    file: 'sparql-query.png',
    tools: ['data-query-sparql', 'language-sparql'],
    example: 'Atlas Platform',
    path: ['Data analysis', 'Queries', 'Overloaded transformers'],
    act: offeredAfter('FILTER ('),
    undo: page => page.keyboard.press('Escape'),
  },
  {
    file: 'cypher-query.png',
    tools: ['data-query-cypher', 'language-cypher'],
    example: 'Atlas Platform',
    path: ['Data analysis', 'Queries', 'Customers behind a substation'],
    act: offeredAfter('RETURN f.'),
    undo: page => page.keyboard.press('Escape'),
  },
  {
    file: 'kql-query.png',
    tools: ['data-query-kql', 'language-kql'],
    example: 'Atlas Platform',
    path: ['Data analysis', 'Queries', 'Late pipelines'],
    act: offeredAfter('| where '),
    undo: page => page.keyboard.press('Escape'),
  },
  {
    file: 'promql-query.png',
    tools: ['data-query-promql', 'language-promql'],
    example: 'Atlas Platform',
    path: ['Data analysis', 'Queries', 'Gateway error rate'],
    act: offeredAfter('sum by (route) ('),
    undo: page => page.keyboard.press('Escape'),
  },
  {
    file: 'csharp-file.png',
    tools: ['source-csharp'],
    example: 'Atlas Platform',
    path: ['Applications', 'Grid Operator Console', 'src', 'Atlas.ConsoleClient', 'Program.cs'],
    tab: 'Program',
  },
  {
    file: 'python-file.png',
    tools: ['source-python'],
    example: 'Atlas Platform',
    path: ['Applications', 'Reading collector', 'reading_collector', 'head_end.py'],
    tab: 'Head-end client',
  },
  {
    file: 'rust-file.png',
    tools: ['source-rust'],
    example: 'Atlas Platform',
    path: ['Applications', 'Smart Meter Hub', 'Crates', 'meter-readings', 'src', 'reading.rs'],
    tab: 'reading',
  },
  {
    file: 'mobile-app.png',
    tools: ['application-mobile'],
    example: 'Field Service App',
    path: ['Technician app'],
    view: 'canvas',
    ready: '#doc .card',
  },
  {
    file: 'geojson-data.png',
    tools: ['data-gis-geojson'],
    example: 'Atlas Platform',
    path: ['Data analysis', 'Map data', 'Substations'],
    view: 'map',
    map: true,
  },
  {
    file: 'graph-query.png',
    tools: ['data-graph-query'],
    example: 'Atlas Platform',
    path: ['Ontology', 'Grid knowledge graph', 'Large transformers'],
  },
  {
    file: 'graph-view.png',
    tools: ['data-graph-view', 'library-graph-query'],
    example: 'Atlas Platform',
    path: ['Ontology', 'Grid knowledge graph', 'Network of Lage Weide'],
  },
  {
    file: 'knowledge-graph.png',
    tools: ['data-knowledge-graph'],
    example: 'Atlas Platform',
    path: ['Ontology', 'Grid knowledge graph'],
  },
  {
    file: 'ontology-model.png',
    tools: ['data-ontology'],
    example: 'Atlas Platform',
    path: ['Ontology', 'Asset model'],
    fit: true,
  },
  {
    file: 'data-pipeline.png',
    tools: ['data-pipeline'],
    example: 'Atlas Platform',
    path: ['Ingestion', 'Pipelines', 'Meter readings to Bronze'],
    fit: true,
    out: 2,
  },
  {
    file: 'schema.png',
    tools: ['data-schema'],
    example: 'Atlas Platform',
    path: ['Schemas', 'Source schemas', 'Meter reading'],
  },
  {
    file: 'data-source.png',
    tools: ['data-source'],
    example: 'Atlas Platform',
    path: ['Ingestion', 'Sources', 'smart-meter-readings.source.yaml'],
    tab: 'Smart meter readings',
  },
  {
    file: 'vocabulary.png',
    tools: ['data-vocabulary'],
    example: 'Atlas Platform',
    path: ['Ontology', 'Vocabularies', 'Asset types'],
  },
  {
    file: 'environment.png',
    tools: ['deployment-environment', 'library-designers'],
    example: 'Atlas Platform',
    path: ['Delivery', 'Environments', 'Production'],
  },
  {
    file: 'release-pipeline.png',
    tools: ['deployment-release', 'library-designers'],
    example: 'Atlas Platform',
    path: ['Delivery', 'Release pipelines', 'Deploy to production'],
    fit: true,
  },
  {
    file: 'markdown-editor.png',
    tools: ['document-markdown'],
    example: 'Atlas Platform',
    path: ['Documentation', 'Architecture overview'],
  },
  {
    file: 'pdf-document.png',
    tools: ['document-pdf', 'library-pdf-reader'],
    example: 'Atlas Platform',
    path: ['Documentation', 'Data quality policy'],
    ready: '#doc .pd-sheet canvas',
    wait: page => page.locator('#doc .pd-link').first().waitFor(),
  },
  {
    file: 'image.png',
    tools: ['document-image', 'library-image'],
    example: 'Atlas Platform',
    path: ['Documentation', 'Substation inspection'],
    ready: '#doc .im-room[data-ready]',
  },
  {
    file: 'svg-drawing.png',
    tools: ['document-svg'],
    example: 'Atlas Platform',
    path: ['Documentation', 'Journey of a meter reading'],
    ready: '#doc .svg-paper svg',
    wait: async page => {
      const gateway = await page.locator('#doc .svg-paper text', { hasText: 'Gateway' }).boundingBox();
      await page.mouse.click(gateway.x + gateway.width / 2, gateway.y + gateway.height / 2);
      await page.locator('#doc .svg-handle').first().waitFor();
    },
  },
  {
    file: 'scene-usd.png',
    tools: ['scene-usd', 'library-scene'],
    example: 'Atlas Platform',
    path: ['Digital twin', 'Riverside substation'],
    ready: '#doc .scene-room[data-ready]',
    wait: async page => {
      await page.locator('#crumb-side').getByRole('button', { name: 'Look at It' }).click();
      await page.locator('#doc .scene-row[data-key="/Substation/InspectionDrone"]').click();
      await page.locator('#toolbox').getByText('Move', { exact: true }).first().click();
      await page.locator('#doc .scene-slider').fill('2');
      await page.waitForTimeout(1500);
    },
  },
  {
    file: 'scene-story.png',
    tools: ['scene-story'],
    example: 'Atlas Platform',
    path: ['Digital twin', 'Morning round'],
    ready: '#doc .scene-room[data-ready]',
    wait: async page => {
      await page.locator('#doc .scene-row', { hasText: 'Transformer T1' }).click({ button: 'right' });
      await page.locator('body > .menu > .mi', { hasText: 'Go to This Shot' }).click();
      await page.locator('#doc .scene-row', { hasText: 'Transformer T1' }).click();
      await page.waitForTimeout(1500);
    },
  },
  {
    file: 'construction-bim-ifc.png',
    tools: ['construction-bim-ifc'],
    example: 'Atlas Platform',
    path: ['Digital twin', 'Operations building'],
    ready: '#doc .bim-room[data-ready]',
    wait: async page => {
      await page.locator('#doc .bim-row', { hasText: 'Control room window 1' }).click();
      await page.waitForTimeout(1500);
    },
  },
  {
    file: 'scene-usd-binary.png',
    tools: ['scene-usd-binary'],
    example: 'Atlas Platform',
    path: ['Digital twin', 'Equipment models', 'Switchgear cabinet'],
    ready: '#doc .scene-room[data-ready]',
    wait: async page => {
      await page.locator('#crumb-side').getByRole('button', { name: 'Look at It' }).click();
      await page.locator('#doc .scene-row[data-key="/SwitchgearCabinet/Door"]').click();
      await page.waitForTimeout(1500);
    },
  },
  {
    file: 'scene-gltf.png',
    tools: ['scene-gltf'],
    example: 'Atlas Platform',
    path: ['Digital twin', 'Equipment models', 'Cooling fan'],
    ready: '#doc .scene-room[data-ready]',
    wait: async page => {
      await page.locator('#crumb-side').getByRole('button', { name: 'Look at It' }).click();
      await page.locator('#doc .scene-row[data-key="nodes/1"]').click();
      await page.locator('#doc .scene-slider').fill('0.2');
      await page.waitForTimeout(1500);
    },
  },
  {
    file: 'scene-glb.png',
    tools: ['scene-glb'],
    example: 'Atlas Platform',
    path: ['Digital twin', 'Equipment models', 'Power transformer'],
    ready: '#doc .scene-room[data-ready]',
    wait: async page => {
      await page.locator('#crumb-side').getByRole('button', { name: 'Look at It' }).click();
      await page.locator('#doc .scene-outline').getByRole('tab', { name: 'Materials' }).click();
      await page.locator('#doc .scene-row[data-key="materials/2"]').click();
      await page.waitForTimeout(1500);
    },
  },
  {
    file: 'website-bookmark.png',
    tools: ['content-bookmark-website'],
    example: 'Atlas Platform',
    path: ['Documentation', 'Smart grid'],
    ready: '#doc .bm-frame',
    wait: page =>
      page
        .frameLocator('#doc iframe.bm-frame')
        .locator('#firstHeading')
        .waitFor({ timeout: 30000 })
        .then(() => page.waitForTimeout(3000)),
  },
  {
    file: 'causal-loop-diagram.png',
    tools: ['knowledge-causal-loop'],
    example: 'Smart Charging Strategy',
    path: ['Explore', 'Congestion dynamics'],
  },
  {
    file: 'dependency-graph.png',
    tools: ['knowledge-dependency-graph'],
    example: 'Smart Charging Strategy',
    path: ['Plan', 'Rollout dependencies'],
    fit: true,
  },
  {
    file: 'organization-structure.png',
    tools: ['knowledge-org-structure'],
    example: 'Atlas Platform',
    path: ['Delivery', 'Teams'],
    fit: true,
  },
  {
    file: 'sankey-diagram.png',
    tools: ['process-sankey'],
    example: 'Atlas Platform',
    path: ['Data analysis', 'Energy flows'],
    fit: true,
  },
  {
    file: 'knowledge-table.png',
    tools: ['knowledge-designer', 'library-filter-bar'],
    example: 'Atlas Platform',
    path: ['Delivery', 'Release work'],
  },
  {
    file: 'hype-cycle-graph.png',
    tools: ['gartner-hype-cycle-graph'],
    example: 'Smart Charging Strategy',
    path: ['Explore', 'Technology hype cycle'],
  },
  {
    file: 'mind-map.png',
    tools: ['knowledge-mind-map'],
    example: 'Smart Charging Strategy',
    path: ['Explore', 'Charging options'],
    fit: true,
  },
  {
    file: 'hierarchical-requirement-designer.png',
    tools: ['requirements-hierarchical-designer'],
    example: 'Atlas Platform',
    path: ['Requirements', 'Web shop', 'Web shop requirements'],
    ready: '#doc .hs-box',
  },
  {
    file: 'agent-behavior-modelling.png',
    tools: ['ai-agent-behavior-modelling'],
    example: 'Atlas Platform',
    path: ['AI', 'Behavior models', 'Bug fixer', 'Bug fixer behavior'],
    ready: '#doc .abm-node',
    fit: true,
  },
  {
    file: 'github-actions.png',
    tools: ['github-actions'],
    example: 'Atlas Platform',
    path: ['GitHub', 'Workflows', 'Release'],
    ready: '#doc .gha-job',
    fit: true,
  },
  {
    file: 'timeline.png',
    tools: ['knowledge-timeline'],
    example: 'Smart Charging Strategy',
    path: ['Plan', 'Rollout roadmap'],
    fit: true,
  },
  {
    file: 'wardley-map.png',
    tools: ['knowledge-wardley-map'],
    example: 'Smart Charging Strategy',
    path: ['Decide', 'Charging value chain'],
  },
  {
    file: 'validation-procedure.png',
    tools: ['quality-procedure'],
    example: 'Atlas Platform',
    path: ['Quality', 'Validation procedures', 'Data quality rules'],
  },
  {
    file: 'test-suite.png',
    tools: ['quality-test-suite'],
    example: 'Atlas Platform',
    path: ['Quality', 'Test suites', 'Portal end-to-end'],
  },
  { file: 'web-page.png', tools: ['web-page'], example: 'Atlas Platform', path: ['Portal', 'Pages', 'Home'] },
  { file: 'theme.png', tools: ['web-theme'], example: 'Atlas Platform', path: ['Portal', 'Portal theme'] },
  {
    file: 'typescript-component.png',
    tools: ['structure-link'],
    example: 'Atlas Platform',
    path: ['Components', 'Live outage map'],
    view: 'canvas',
    ready: '#doc .card',
  },
  {
    file: 'typescript-file.png',
    tools: ['source-typescript'],
    example: 'Atlas Platform',
    path: ['Components', 'Live outage map', 'src', 'OutageMap.tsx'],
    tab: 'Outage map view',
  },
  {
    file: 'music-engraving.png',
    tools: ['arts-music-engraving', 'library-vexflow', 'library-pdf', 'library-soundfont'],
    example: 'Atlas Platform',
    path: ['Arts', 'Mozart - Eine kleine Nachtmusik, KV 525', 'Score'],
    ready: '#doc .me-room svg',
  },
  {
    file: 'chemistry-structural-formulas.png',
    tools: ['chemistry-structural-formulas'],
    example: 'Atlas Platform',
    path: ['Chemistry', 'Electrolyte of the grid batteries'],
    ready: '#doc .cml .cml-bond',
    act: async page => {
      await page.locator('#doc .cml rect.cml-hit[data-el^="m:"]').first().click();
    },
  },
  {
    file: 'science-math-mathml.png',
    tools: ['science-math-mathml', 'library-math'],
    example: 'Atlas Platform',
    path: ['Science', 'Quadratic formula'],
    fit: true,
    ready: '#doc .mm-sheet .mm-chain math',
    act: async page => {
      await page.locator('#doc .mm-sheet tr[data-step]').nth(2).click();
    },
  },
  {
    file: 'science-math-openmath.png',
    tools: ['science-math-openmath'],
    example: 'Atlas Platform',
    path: ['Science', 'Losses on a feeder'],
    fit: true,
    ready: '#doc .mm-sheet .mm-chain math',
    act: async page => {
      await page.locator('#doc .mm-sheet tr[data-step]').nth(2).click();
    },
  },
  {
    file: 'owl-ontology.png',
    tools: ['data-ontology-owl'],
    example: 'Atlas Platform',
    path: ['Ontology', 'Grid ontology'],
    view: 'designer',
    ready: '#doc .owl-list .owl-row',
    act: async page => {
      await page.locator('#doc .owl-row', { hasText: 'Substation' }).first().click();
      await page.locator('#doc .owl-describe h3').waitFor();
    },
  },
  {
    file: 'solution.png',
    tools: ['structure-solution'],
    example: 'Atlas Platform',
    path: [],
    view: 'canvas',
    ready: '#doc .card',
  },
  {
    file: 'area.png',
    tools: ['structure-area'],
    example: 'Atlas Platform',
    path: ['Data analysis'],
    view: 'canvas',
    ready: '#doc .card',
  },
  /* taken on the program by test/e2e/net-packages.mjs, test/e2e/net-analysis.mjs, test/e2e/claude-project.mjs,
     test/e2e/git-history.mjs, test/e2e/network-clients.mjs, test/e2e/snmp.mjs and
     test/e2e/tool-builder.mjs (readme.md), and only copied here */
  { file: 'code-git-history.png', tools: ['code-git-history'], taken: false },
  {
    file: 'reporting-rdl.png',
    tools: ['reporting-rdl'],
    example: 'Atlas Platform',
    path: ['Data analysis', 'Views', 'Outage heatmap'],
    ready: '#doc .rp-chart',
    wait: page => pressed(page, 'Outages by region and cause'),
  },
  {
    file: 'reporting-jrxml.png',
    tools: ['reporting-jrxml', 'library-report'],
    example: 'Atlas Platform',
    path: ['Data analysis', 'Views', 'Load forecast overview'],
    ready: '#doc .rp-chart',
    wait: page => pressed(page, 'System load, last 24 hours'),
  },
  {
    file: 'component.png',
    tools: ['component-web'],
    example: 'Atlas Platform',
    path: ['Components', 'Design system', 'Card grid'],
  },
  {
    file: 'json-file.png',
    tools: ['source-json'],
    example: 'Atlas Platform',
    context: 'written',
    act: written('JSON file', 'meter-readings', JSON_TEXT),
  },
  {
    file: 'yaml-file.png',
    tools: ['source-yaml'],
    example: 'Atlas Platform',
    context: 'written',
    act: written('YAML file', 'collector-settings', YAML_TEXT),
  },
  {
    file: 'css-file.png',
    tools: ['source-css'],
    example: 'Atlas Platform',
    context: 'written',
    act: written('CSS file', 'meter-card', CSS_TEXT),
  },
  {
    file: 'platform-service.png',
    tools: ['platform-service'],
    example: 'Atlas Platform',
    path: ['Delivery', 'Platform services', 'Key vault'],
  },
  {
    file: 'message-channel.png',
    tools: ['platform-channel'],
    example: 'Atlas Platform',
    path: ['Delivery', 'Platform services', 'Meter events'],
  },
  {
    file: 'data-store.png',
    tools: ['platform-data-store'],
    example: 'Atlas Platform',
    path: ['Delivery', 'Platform services', 'Silver lake'],
  },
  {
    file: 'service.png',
    tools: ['application-service'],
    example: 'Field Service App',
    context: 'made',
    act: made('Service', 'Dispatch service', [
      ['Source project', 'Dispatch'],
      ['Schema', 'Job'],
      ['Schema', 'Technician'],
    ]),
  },
  {
    file: 'web-application.png',
    tools: ['application-web'],
    example: 'Field Service App',
    context: 'made',
    act: made('Web application', 'Dispatch board', [
      ['Web page', 'Jobs'],
      ['Component', 'Job card'],
      ['Theme', 'Board theme'],
    ]),
  },
  {
    file: 'source-project.png',
    tools: ['application-project'],
    example: 'Field Service App',
    context: 'made',
    act: made('Source project', 'Dispatch tools', [
      ['Source file', 'main'],
      ['Group', 'Helpers'],
    ]),
  },
  {
    file: 'source-file.png',
    tools: ['source-file'],
    example: 'Atlas Platform',
    path: ['Components', 'Live outage map', 'vite.config.ts'],
  },
  {
    file: 'visualize.png',
    tools: ['knowledge-causal-loop-visualization'],
    example: 'Smart Charging Strategy',
    path: ['Explore', 'Congestion dynamics'],
    view: 'visualize',
    ready: '#doc iframe',
    wait: page => page.waitForTimeout(3000),
  },
  { file: 'component-typescript.png', tools: ['component-typescript', 'library-typescript'], taken: false },
  { file: 'code-dotnet-packages.png', tools: ['code-dotnet-packages'], taken: false },
  { file: 'code-dotnet-analysis-sonar.png', tools: ['code-dotnet-analysis-sonar'], taken: false },
  { file: 'claude-project-viewer.png', tools: ['ai-anthropic-project'], taken: false },
  { file: 'network-client-rest.png', tools: ['network-client-rest', 'library-network-client'], taken: false },
  { file: 'network-client-websockets.png', tools: ['network-client-websockets'], taken: false },
  { file: 'network-client-grpc.png', tools: ['network-client-grpc'], taken: false },
  { file: 'network-client-tcp.png', tools: ['network-client-tcp'], taken: false },
  { file: 'network-client-udp.png', tools: ['network-client-udp'], taken: false },
  { file: 'network-snmp.png', tools: ['network-snmp'], taken: false },
  { file: 'code-tool-builder.png', tools: ['code-tool-builder'], taken: false },
];

/* a stripe button of a tool window, which shows or hides it */
const toolWindow = (page, name) => page.locator(`[data-tw="${name}"]`).first().click();
/* The images of the tools' documentation alone, per image as above, and: the tools whose docs/ folder it goes into, what
   is done before it is taken (act), the part of the page it shows where it is not the viewport (clip), what is done
   after (undo), and where the page is not the example's IDE, the page (url). An image with no path opens no document. */
const TOOL_IMAGES = [
  {
    file: 'ide.png',
    tools: ['ide-shell'],
    example: 'Atlas Platform',
    path: [],
    view: 'canvas',
    ready: '#doc .card',
    act: page => toolWindow(page, 'git'),
    undo: page => toolWindow(page, 'git'),
  },
  {
    file: 'explorer.png',
    tools: ['ide-hierarchy', 'ide-io'],
    example: 'Atlas Platform',
    act: async page => {
      for (const folder of ['Ingestion', 'Sources', 'Pipelines', 'Ontology']) {
        await expand(page, folder);
      }
    },
    clip: '#dock-left',
  },
  {
    file: 'toolbox.png',
    tools: ['ide-toolbox'],
    example: 'Atlas Platform',
    path: ['Documentation', 'Platform sketch'],
    clip: '#place-right-top',
  },
  {
    file: 'properties.png',
    tools: ['ide-properties'],
    example: 'Atlas Platform',
    path: ['Documentation', 'Release notes'],
    clip: '#place-right-bottom',
  },
  {
    file: 'git.png',
    tools: ['ide-git', 'git-storage'],
    example: 'Atlas Platform',
    act: page => toolWindow(page, 'git'),
    clip: '#dock-bottom',
    undo: page => toolWindow(page, 'git'),
  },
  {
    file: 'commit.png',
    tools: ['ide-commit'],
    example: 'Atlas Platform',
    path: ['Documentation', 'Architecture overview'],
    act: page => toolWindow(page, 'commit'),
    /* the Commit window takes the Explorer's place, which comes back */
    undo: page => toolWindow(page, 'explorer'),
  },
  {
    file: 'problems.png',
    tools: ['ide-problems'],
    example: 'Atlas Platform',
    path: ['Ingestion', 'Pipelines', 'Meter readings to Bronze'],
    fit: true,
    out: 2,
    act: page => toolWindow(page, 'problems'),
    undo: page => toolWindow(page, 'problems'),
  },
  {
    file: 'agent.png',
    tools: ['ide-agent'],
    example: 'Smart Charging Strategy',
    path: ['Explore', 'Charging options'],
    fit: true,
    act: page => toolWindow(page, 'agent'),
    undo: page => toolWindow(page, 'agent'),
  },
  {
    file: 'settings.png',
    tools: ['ide-settings'],
    example: 'Atlas Platform',
    act: async page => {
      await page.keyboard.press('Control+Alt+S');
      await page.locator('.dlg').first().waitFor();
    },
    undo: page => page.keyboard.press('Escape'),
  },
  {
    file: 'osm-overpass-settings.png',
    tools: ['data-gis-osm-overpass'],
    example: 'Atlas Platform',
    act: async page => {
      await page.keyboard.press('Control+Alt+S');
      await page.locator('.dlg').first().waitFor();
      await page.locator('.st-page[data-page="Tools"]').click();
      await page.locator('[data-level="user"]').first().click();
      const row = page.locator('.st-tool[data-key="tools.data-gis-osm-overpass"]');
      await row.locator('.st-fold').click();
      await row.locator('.st-entries').waitFor();
      await row.scrollIntoViewIfNeeded();
    },
    clip: '.dlg',
    undo: page => page.keyboard.press('Escape'),
  },
  {
    file: 'icon-picker.png',
    tools: ['ide-symbols'],
    example: 'Atlas Platform',
    path: ['Ontology', 'Asset model'],
    act: async page => {
      await page.locator('#p-icon').click();
      await page.waitForTimeout(500);
    },
    undo: page => page.keyboard.press('Escape'),
  },
  {
    file: 'link.png',
    tools: ['ide-links'],
    example: 'Atlas Platform',
    path: ['Delivery', 'Release work'],
    act: async page => {
      await page.locator('#doc tbody .ttl').first().click({ button: 'right' });
      await menuItem(page, 'Link').click();
      await page.locator('.dlg').first().waitFor();
    },
    undo: page => page.keyboard.press('Escape'),
  },
  {
    file: 'collaborate.png',
    tools: ['ide-collaboration', 'collaborate'],
    example: 'Atlas Platform',
    path: ['Documentation', 'Platform sketch'],
    ready: '#doc #sc-surface',
    act: async page => {
      const room = await page.locator('#doc').boundingBox();
      await page.mouse.click(room.x + room.width - 40, room.y + 30, { button: 'right' });
      await menuItem(page, 'Collaborate').click();
      await page.locator('.dlg').first().waitFor();
    },
    undo: page => page.keyboard.press('Escape'),
  },
  {
    file: 'group.png',
    tools: ['structure-group'],
    example: 'Atlas Platform',
    path: ['Ingestion', 'Pipelines'],
    view: 'canvas',
    ready: '#doc .card',
  },
  {
    file: 'file.png',
    tools: ['structure-file'],
    example: 'Atlas Platform',
    path: ['Components', 'Live outage map', 'package.json'],
  },
  {
    file: 'users.png',
    tools: ['admin-users', 'admin-portal', 'ide-administration'],
    example: 'Administration',
    url: 'admin/index.html?backend=browser',
    path: ['Users'],
    ready: '#doc table',
  },
  {
    file: 'user.png',
    tools: ['admin-user'],
    example: 'Administration',
    url: 'admin/index.html?backend=browser',
    path: ['Users', 'Sam Rivera'],
  },
  {
    file: 'workspace.png',
    tools: ['admin-workspace'],
    example: 'Administration',
    url: 'admin/index.html?backend=browser',
    path: ['Users', 'Sam Rivera', 'Default'],
  },
  {
    file: 'repository.png',
    tools: ['admin-repository'],
    example: 'Administration',
    url: 'admin/index.html?backend=browser',
    path: ['Users', 'Sam Rivera', 'Default', 'atlas-platform'],
  },
];

/* every image of this folder that was asked for, into the docs/ folder of each tool it shows */
const copy = asked => {
  for (const image of IMAGES.filter(one => asked.length === 0 || asked.includes(one.file))) {
    for (const tool of image.tools) {
      mkdirSync(docsOf(tool), { recursive: true });
      copyFileSync(join(HERE, image.file), join(docsOf(tool), image.file));
    }
  }
};
/* --copy takes no image, and copies those of this folder into the tools' docs/ folders */
if (process.argv.includes('--copy')) {
  copy([]);
  /* and the small picture of each that changed, for the New Project wizard (small.mjs) */
  await writeSmall();
  process.exit(0);
}
const asked = process.argv.slice(2);
const all = [...IMAGES.filter(image => image.taken !== false), ...TOOL_IMAGES.map(image => ({ ...image, docs: true }))];
const images = all.filter(image => asked.length === 0 || asked.includes(image.file));
const site = await serve(PAGES);
const browser = await chromium.launch();
let failed = 0;
/* the images taken in one page, which the documents and items of one example are opened and made in */
const contextOf = image => `${image.example}/${image.context ?? ''}`;
for (const key of [...new Set(images.map(contextOf))]) {
  const first = images.find(image => contextOf(image) === key);
  const { example } = first;
  const context = await browser.newContext({ viewport: VIEWPORT, colorScheme: 'dark' });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  if (process.env.CAPTURE_DEBUG) {
    page.on('console', message => {
      console.log('  console:', message.type(), message.text().slice(0, 300));
    });
  }
  if (first.url) {
    await page.goto(site.url + first.url);
  } else {
    await page.goto(site.url + 'projects/index.html?backend=browser');
    await page.locator('.pj-row', { hasText: example }).first().dblclick();
  }
  await page.locator('#tree .row .nm', { hasText: example }).first().waitFor();
  await page.waitForTimeout(1000);
  /* the documents the example opens with are closed, and so is the Git panel, so the document has the room */
  await closeAll(page);
  if (await page.getByText('HEAD (Current Branch)').isVisible()) {
    await page.locator('[data-tw="git"]').first().click();
  }
  for (const image of images.filter(candidate => contextOf(candidate) === key)) {
    /* an image of this folder is written here, and one of a tool's documentation into a folder of its own */
    const path = image.docs ? join(docsOf(image.tools[0]), image.file) : join(HERE, image.file);
    try {
      /* each image shows its own document alone: the Explorer folded up to the project, no other document open */
      await page.locator('#ex-col').click();
      await expand(page, example);
      if (image.path) {
        for (const [at, folder] of image.path.entries()) {
          /* the images show the files of a linked repository of code, which starts as Logical Structure, but
             where the path is that of the structure (logical) */
          if (at === 1 && !image.logical && (image.path[0] === 'Applications' || folder === 'Live outage map')) {
            await viewAs(page, folder, 'File System');
            /* it says that it was saved, over the panels, for a few seconds */
            await page.waitForFunction(() => !document.querySelector('body > .toast'));
          }
          if (at < image.path.length - 1) {
            await expand(page, folder);
          }
        }
        const name = image.path.at(-1) ?? example;
        await (image.inner ? innerRow(page, name) : row(page, name)).dblclick();
        await page.locator('#tabs .on', { hasText: image.tab ?? name }).waitFor();
        if (image.view) {
          await page.locator(`#dm [data-dm="${image.view}"]`).click();
        }
        await page
          .locator(image.ready ?? '#doc .tool')
          .first()
          .waitFor();
      }
      /* a diagram wider than the room is fitted into it, so none of it is cut off at the edge */
      if (image.fit) {
        await page.locator('[id$="-fit"]:visible').first().click();
      }
      for (let step = 0; step < (image.out ?? 0); step++) {
        await page.locator('[id$="-out"]:visible').first().click();
      }
      await image.wait?.(page);
      if (!image.act) {
        await page.mouse.move(VIEWPORT.width - 2, VIEWPORT.height - 2);
      }
      /* a map draws its base from the internet: its tiles are waited for, so the base map is in the image */
      if (image.map) {
        await page.waitForFunction(
          () => {
            const tiles = [...document.querySelectorAll('#doc img')].filter(img => img.src.includes('tile.'));
            return tiles.length > 0 && tiles.every(img => img.complete && img.naturalWidth > 0);
          },
          undefined,
          { timeout: 30000 },
        );
      }
      await page.waitForTimeout(image.map ? 3000 : 1500);
      await image.act?.(page);
      if (image.act) {
        await page.waitForTimeout(1000);
      }
      mkdirSync(dirname(path), { recursive: true });
      if (image.clip) {
        await page.locator(image.clip).first().screenshot({ path });
      } else {
        await page.screenshot({ path });
      }
      /* and into the docs/ folder of every other tool it shows */
      if (image.docs) {
        for (const tool of image.tools.slice(1)) {
          mkdirSync(docsOf(tool), { recursive: true });
          copyFileSync(path, join(docsOf(tool), image.file));
        }
      }
      console.log(`${image.file}: taken`);
      await image.undo?.(page);
      await closeAll(page);
    } catch (error) {
      failed++;
      console.error(`${image.file}: ${error.message}`);
      if (process.env.CAPTURE_DEBUG) {
        await page.screenshot({ path: join(HERE, `failed-${image.file}`) });
      }
      await page.keyboard.press('Escape');
      /* what a failed image opened is closed, so the next one starts as every other does */
      await closeAll(page);
    }
  }
  await context.close();
}
await browser.close();
await site.close?.();
copy(asked);
await writeSmall();
process.exit(failed ? 1 : 0);
