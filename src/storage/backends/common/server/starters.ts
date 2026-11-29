/* What a new item starts with, by its tool: a small document that shows what the tool is for, which a person makes
   their own. A tool that is not named here starts with nothing, and says so itself. */
import type {
  CausalLoopDocument,
  DependencyDocument,
  HypeCycleDocument,
  HypeGraphDocument,
  KnowledgeDocument,
  KnowledgeTableDocument,
  MindMapDocument,
  OntologyDocument,
  RequirementsDocument,
  TimelineDocument,
  WardleyDocument,
} from '../../../documents';

/* a month some months from this one, as a timeline writes it */
const month = (ahead: number): string => {
  const now = new Date();
  const at = new Date(now.getFullYear(), now.getMonth() + ahead, 1);
  return `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}`;
};

const STARTERS: Record<string, (name: string) => unknown> = {
  onto: (): OntologyDocument => ({ entities: {}, relations: [] }),
  mind: (name): MindMapDocument => ({
    root: {
      text: name,
      children: [
        { text: 'Why', children: [{ text: 'The need' }, { text: 'Who it is for' }] },
        { text: 'What', children: [{ text: 'In scope' }, { text: 'Out of scope' }] },
        { text: 'How', children: [{ text: 'First step' }, { text: 'Risks' }] },
        { text: 'Open questions' },
      ],
    },
  }),
  timeline: (): TimelineDocument => ({
    elements: [
      { name: 'Start', begin: month(0), row: 1 },
      { name: 'Discover', begin: month(0), end: month(2), row: 1 },
      { name: 'First version', begin: month(3), end: month(5), row: 0 },
      { name: 'Pilot', begin: month(6), end: month(8), row: 0 },
      { name: 'Prepare the roll-out', begin: month(4), end: month(8), row: 2 },
      { name: 'Go live', begin: month(9), row: 1 },
      { name: 'Everyone', begin: month(9), end: month(13), row: 2 },
    ],
    relations: [
      { from: 0, to: 1 },
      { from: 1, to: 2 },
      { from: 1, to: 4 },
      { from: 2, to: 3 },
      { from: 3, to: 5, label: 'decides' },
      { from: 4, to: 5 },
      { from: 5, to: 6 },
    ],
  }),
  deps: (): DependencyDocument => ({
    nodes: [
      { name: 'Agree on the goal', state: 'done' },
      { name: 'Design', state: 'doing' },
      { name: 'Build the first part', state: 'todo' },
      { name: 'Build the second part', state: 'todo' },
      { name: 'Test', state: 'todo' },
      { name: 'Release', state: 'todo' },
    ],
    edges: [
      [1, 0],
      [2, 1],
      [3, 1],
      [4, 2],
      [4, 3],
      [5, 4],
    ],
  }),
  knowledge: (): KnowledgeDocument => ({
    properties: [
      { name: 'Title', type: 'title' },
      { name: 'Type', type: 'select' },
      { name: 'Status', type: 'select' },
      { name: 'Owner', type: 'person' },
      { name: 'Updated', type: 'date' },
    ],
    entries: [
      { cells: ['What we decided first', 'Decision', 'Accepted', '', month(0) + '-01'] },
      { cells: ['What we learned', 'Insight', 'Draft', '', month(0) + '-01'] },
      { cells: ['What we still ask ourselves', 'Question', 'Open', '', month(0) + '-01'] },
    ],
  }),
  table: (): KnowledgeTableDocument => ({
    properties: [
      { id: 'name', name: 'Name', type: 'title' },
      {
        id: 'type',
        name: 'Type',
        type: 'selection',
        options: [
          { name: 'Decision', colour: 'blue' },
          { name: 'Insight', colour: 'green' },
          { name: 'Question', colour: 'orange' },
        ],
      },
      { id: 'tags', name: 'Tags', type: 'multipleSelection', options: [{ name: 'Important', colour: 'red' }] },
      { id: 'since', name: 'Since', type: 'date' },
      { id: 'settled', name: 'Settled', type: 'checkbox' },
      { id: 'follows', name: 'Follows from', type: 'relation' },
    ],
    rows: [
      {
        id: 'first',
        values: { name: 'What we decided first', type: 'Decision', since: month(0) + '-01', settled: true },
      },
      {
        id: 'learned',
        values: { name: 'What we learned', type: 'Insight', tags: ['Important'], since: month(0) + '-01' },
      },
      {
        id: 'asked',
        values: {
          name: 'What we still ask ourselves',
          type: 'Question',
          since: month(0) + '-01',
          follows: ['learned'],
        },
      },
    ],
    views: [{ name: 'All' }, { name: 'Open', filter: { property: 'settled', is: '' } }],
  }),
  hypegraph: (): HypeGraphDocument => ({
    trends: [
      { name: 'Established practice', start: month(-96), stop: month(-12), row: 0, phases: 4, tags: ['practice'] },
      { name: 'Maturing technology', start: month(-48), stop: month(36), row: 1, phases: 4, tags: ['technology'] },
      { name: 'Hyped technology', start: month(-18), stop: month(60), row: 2, phases: 3, tags: ['technology'] },
      { name: 'Emerging idea', start: month(-3), stop: month(72), row: 3, phases: 2, tags: ['idea'] },
    ],
    triggers: [{ name: 'A breakthrough', at: month(-24), row: 3 }],
    influences: [
      { trend: 0, to: 1 },
      { trend: 1, to: 2 },
      { trigger: 0, to: 2 },
      { trend: 2, to: 3 },
    ],
  }),
  hype: (): HypeCycleDocument => ({
    trends: [
      { name: 'Emerging idea', at: 8, plateau: 'over 10 years' },
      { name: 'Hyped technology', at: 24, plateau: '5 to 10 years' },
      { name: 'Disappointing technology', at: 47, plateau: '5 to 10 years' },
      { name: 'Maturing practice', at: 70, plateau: '2 to 5 years' },
      { name: 'Established practice', at: 92, plateau: 'under 2 years' },
    ],
  }),
  wardley: (): WardleyDocument => ({
    components: [
      { name: 'User', visibility: 0.96, evolution: 0.5, user: true },
      { name: 'What the user needs', visibility: 0.8, evolution: 0.5 },
      { name: 'Capability', visibility: 0.58, evolution: 0.32, evolving: 0.52 },
      { name: 'Component', visibility: 0.36, evolution: 0.66 },
      { name: 'Utility', visibility: 0.12, evolution: 0.9 },
    ],
    needs: [
      [0, 1],
      [1, 2],
      [1, 3],
      [2, 3],
      [3, 4],
    ],
  }),
  loops: (): CausalLoopDocument => ({
    variables: [
      { name: 'Demand', x: 230, y: 0 },
      { name: 'Revenue', x: 500, y: 110 },
      { name: 'Investment', x: 400, y: 300 },
      { name: 'Quality', x: 20, y: 300 },
      { name: 'Workload', x: 240, y: 150 },
    ],
    links: [
      { from: 0, to: 1, sign: '+' },
      { from: 1, to: 2, sign: '+' },
      { from: 2, to: 3, sign: '+', delay: true },
      { from: 3, to: 0, sign: '+' },
      { from: 0, to: 4, sign: '+' },
      { from: 4, to: 3, sign: '-' },
    ],
    loops: [
      { name: 'Growth', type: 'R', x: 400, y: 200 },
      { name: 'Limits to growth', type: 'B', x: 168, y: 182 },
    ],
  }),
  reqs: (name): RequirementsDocument => ({
    requirements: [
      {
        id: 'GOAL-1',
        title: name,
        text: 'What this is for, in one sentence.',
        state: 'Draft',
        children: [
          {
            id: 'REQ-1',
            title: 'The first thing it has to do',
            state: 'Draft',
            priority: 'Must',
            children: [
              { id: 'REQ-1.1', title: 'A part of that which can be checked', state: 'Draft', priority: 'Must' },
              { id: 'REQ-1.2', title: 'Another part of it', state: 'Draft', priority: 'Should' },
            ],
          },
          { id: 'REQ-2', title: 'The second thing it has to do', state: 'Draft', priority: 'Could' },
        ],
      },
    ],
  }),
};

/* the text a new item of a tool starts with, when its tool has one */
export const starterOf = (tool: string, name: string): string | undefined =>
  Object.hasOwn(STARTERS, tool) ? JSON.stringify(STARTERS[tool](name)) : undefined;
