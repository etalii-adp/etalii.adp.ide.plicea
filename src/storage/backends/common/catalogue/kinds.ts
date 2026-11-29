/* The catalogue's kinds of item: what the kind is called in the files of a project, label, icon, colour, stored form,
   tool, and the kinds an item of the kind takes. With them, what each tool is called and the lists the tools offer a
   choice from. */
import type { MessageInitShape } from '@bufbuild/protobuf';
import type { KindSchema } from '../../../gen/adp/storage/v1/catalogue_pb';

type KindInit = MessageInitShape<typeof KindSchema>;

/* The version every kind has now. A kind gets one of its own the day what is kept of its items changes. */
const VERSION = '0.0.1';
/* What a kind is called in the files of a project: a media type, adp/ and then what the kind belongs to and what it is,
   with a semantic version after an @. */
const typeOf = (called: string): string => `adp/${called}@${VERSION}`;

/* called is what the kind belongs to and what it is, as its type has it; stored says how an item is kept: a file
   suffix, the files of its folder, or '@' for inside its parent's file */
const kind = (
  name: string,
  called: string,
  label: string,
  icon: string,
  colour: string,
  stored?: string | string[],
  tool = '',
  takes: string[] = [],
): KindInit => ({
  name,
  type: typeOf(called),
  label,
  icon,
  colour,
  tool,
  takes,
  storedSuffix: typeof stored === 'string' && stored !== '@' ? stored : '',
  storedFiles: Array.isArray(stored) ? stored : [],
  storedInside: stored === '@',
});

export const KINDS: KindInit[] = [
  kind('solution', 'structure-solution', 'Solution', 'cube', 'blue'),
  /* an area that is added takes whatever a solution is made of; the areas of a seed say themselves what they take */
  kind('area', 'structure-area', 'Area', 'folder', 'muted', undefined, '', [
    'group',
    'source',
    'pipeline',
    'schema',
    'ontology',
    'vocabulary',
    'model',
    'prompt',
    'agent',
    'evalset',
    'dashboard',
    'code',
    'notebook',
    'page',
    'theme',
    'component',
    'tscomponent',
    'csapp',
    'pyproject',
    'release',
    'environment',
    'testsuite',
    'procedure',
    'mindmap',
    'timeline',
    'depgraph',
    'knowledgebase',
    'knowledgetable',
    'hypecycle',
    'hypegraph',
    'wardley',
    'causalloop',
    'requirements',
    'doc',
  ]),
  kind('group', 'structure-group', 'Group', 'folder', 'muted'),
  kind('source', 'data-source', 'Data source', 'plug', 'teal', '.source.yaml', 'form'),
  kind(
    'pipeline',
    'data-pipeline',
    'Data pipeline',
    'flow',
    'green',
    ['pipeline.did', 'mapping.yaml', 'transform.sql'],
    'flow',
  ),
  kind('schema', 'data-schema', 'Schema', 'braces', 'yellow', '.schema.json', 'schema'),
  kind('entity', 'data-entity', 'Entity type', 'shapes', 'purple', '@', 'entity'),
  kind('ontology', 'data-ontology', 'Ontology model', 'graph', 'purple', ['model.did', 'shapes.ttl'], 'onto', [
    'entity',
  ]),
  kind('vocabulary', 'data-vocabulary', 'Vocabulary', 'list', 'purple', '.skos.ttl', 'code'),
  kind('model', 'ai-model', 'AI model', 'chip', 'orange', ['model.ded', 'evaluation.yaml'], 'form'),
  kind('prompt', 'ai-prompt', 'Prompt', 'chat', 'orange', '.prompt.md', 'code'),
  kind('agent', 'ai-agent', 'Agent', 'bot', 'orange', ['agent.ded', 'instructions.md', 'tools.yaml'], 'form'),
  kind('evalset', 'ai-evaluation-set', 'Evaluation set', 'beaker', 'orange', '.eval.jsonl', 'check'),
  kind('dashboard', 'analysis-view', 'Analysis view', 'chart', 'blue', ['view.ded', 'queries.sql'], 'dash'),
  kind('notebook', 'analysis-notebook', 'Notebook', 'notebook', 'blue', '.ipynb', 'code'),
  kind('page', 'web-page', 'Web page', 'window', 'teal', ['page.ded', 'page.html', 'page.css'], 'page'),
  kind('theme', 'web-theme', 'Theme', 'palette', 'teal', '.theme.json', 'form'),
  kind(
    'component',
    'component-web',
    'Component',
    'puzzle',
    'purple',
    ['component.ded', 'component.tsx', 'component.css'],
    'form',
  ),
  kind('tscomponent', 'component-tscript', 'TypeScript component', 'puzzle', 'blue', undefined, '', [
    'typescript',
    'group',
  ]),
  kind('typescript', 'source-tscript', 'TypeScript file', 'filecode', 'blue', '.ts', 'code'),
  kind('csapp', 'application-console-csharp', 'C# console application', 'terminal', 'purple', undefined, '', [
    'csharp',
    'group',
  ]),
  kind('csharp', 'source-csharp', 'C# file', 'filecode', 'purple', '.cs', 'code'),
  kind('pyproject', 'application-project-python', 'Python project', 'package', 'blue', undefined, '', [
    'python',
    'group',
  ]),
  kind('python', 'source-python', 'Python file', 'filecode', 'blue', '.py', 'code'),
  kind('release', 'deployment-release', 'Release pipeline', 'rocket', 'red', ['pipeline.did', 'stages.yaml'], 'flow'),
  kind('environment', 'deployment-environment', 'Environment', 'server', 'red', '.env.yaml', 'form'),
  kind('testsuite', 'quality-test-suite', 'Test suite', 'check', 'green', ['suite.yaml', 'cases.jsonl'], 'check'),
  kind('procedure', 'quality-procedure', 'Validation procedure', 'clipboard', 'green', '.procedure.ded', 'check'),
  /* knowledge management: each is one file, in the form the ADP tool of its type keeps it in */
  kind('mindmap', 'knowledge-mind-map', 'Mind map', 'mindmap', 'purple', '.mm', 'mind'),
  kind('timeline', 'knowledge-timeline', 'Timeline', 'timeline', 'blue', '.tml', 'timeline'),
  kind('depgraph', 'knowledge-dependency-graph', 'Dependency graph', 'depgraph', 'teal', '.dgr', 'deps'),
  kind('knowledgebase', 'knowledge-base', 'Knowledge base', 'table', 'yellow', '.kb.yaml', 'knowledge'),
  kind('knowledgetable', 'knowledge-designer', 'Knowledge table', 'sheet', 'yellow', '.knowledge.yaml', 'table'),
  kind('hypecycle', 'knowledge-technology-radar', 'Technology radar', 'hypecycle', 'orange', '.radar.yaml', 'hype'),
  kind(
    'hypegraph',
    'knowledge-hype-cycle-graph',
    'Gartner hype cycle graph',
    'hypegraph',
    'orange',
    '.ghg',
    'hypegraph',
  ),
  kind('wardley', 'knowledge-wardley-map', 'Wardley map', 'wardley', 'green', '.owm', 'wardley'),
  kind('causalloop', 'knowledge-causal-loop', 'Causal loop diagram', 'causalloop', 'red', '.cld', 'loops'),
  kind(
    'requirements',
    'knowledge-requirements',
    'Hierarchical requirements',
    'reqtree',
    'blue',
    '.requirements.md',
    'reqs',
  ),
  kind('doc', 'document-markdown', 'Document', 'doc', 'muted', '.md', 'doc'),
  kind('code', 'analysis-query', 'Query', 'code', 'yellow', '.sql', 'code'),
  kind('file', 'structure-file', 'File', 'file', 'muted'),
  /* What the recipes of the New Project wizard bring beside the kinds above. No kind above takes one of these: a level
     takes them where a recipe says so. */
  kind('webapp', 'application-web', 'Web application', 'window', 'teal', undefined, '', [
    'group',
    'page',
    'component',
    'tscomponent',
    'theme',
  ]),
  kind('mobileapp', 'application-mobile', 'Mobile app', 'phone', 'teal', undefined, '', [
    'group',
    'page',
    'component',
    'tscomponent',
    'theme',
  ]),
  kind('service', 'application-service', 'Service', 'server', 'blue', undefined, '', ['group', 'srcproject', 'schema']),
  kind('srcproject', 'application-project', 'Source project', 'package', 'blue', undefined, '', ['srcfile', 'group']),
  kind('srcfile', 'source-file', 'Source file', 'filecode', 'blue', '', 'code'),
  kind('datastore', 'platform-data-store', 'Data store', 'database', 'yellow', '.store.yaml', 'form'),
  kind('channel', 'platform-channel', 'Message channel', 'queue', 'green', '.channel.yaml', 'form'),
  kind('platformservice', 'platform-service', 'Platform service', 'cloud', 'red', '.service.yaml', 'form'),
];

/* what each tool is called */
export const WORDS: Record<string, string> = {
  flow: 'Diagram',
  onto: 'Diagram',
  entity: 'Designer',
  schema: 'Designer',
  form: 'Designer',
  check: 'Designer',
  dash: 'Designer',
  page: 'Designer',
  code: 'Editor',
  doc: 'Editor',
  mind: 'Diagram',
  timeline: 'Diagram',
  deps: 'Diagram',
  knowledge: 'Designer',
  table: 'Designer',
  hype: 'Diagram',
  hypegraph: 'Diagram',
  wardley: 'Diagram',
  loops: 'Diagram',
  reqs: 'Designer',
};

/* the lists a tool offers a choice from */
export const OPTIONS: Record<string, string[]> = {
  'attribute-types': ['text', 'int', 'decimal', 'date', 'datetime', 'boolean', 'enum', 'geo', 'kV', 'A', 'kVA', 'EUR'],
  'field-types': ['string', 'int', 'decimal', 'boolean', 'date', 'datetime', 'enum', 'object', 'array'],
  'schema-formats': ['JSON', 'Avro', 'Parquet', 'CSV'],
  'schema-compatibility': ['Backward', 'Forward', 'Full', 'None'],
  /* the colours a note on a canvas can have; a new note gets the first */
  'note-colours': ['yellow', 'green', 'teal', 'blue', 'purple', 'red', 'orange'],
};

/* what a level takes when it does not say */
export const DEFAULT_ACCEPTS = ['group', 'doc'];
