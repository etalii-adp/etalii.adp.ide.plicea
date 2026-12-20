/* What a new agent behavior model starts with, as the standalone IDE writes one (AbmWriter.EmptyDocument): a Markdown
   file an agent can follow from the first save, with CRLF. It explains itself to the agent: a model reading the file
   has no diagram beside it, so the file says what a behavior tree is and what each keyword means, in a section of its
   own before the tree. Like every starter of a text it has no final line ending: the file that is made of it gets one. */
const EOL = '\r\n';

/* the section that tells the agent how to follow the tree */
export const LEGEND: readonly string[] = [
  '## How to follow the behavior',
  '',
  'The behavior below is a behavior tree, and it is your instructions. Start at its first node and work through it from the top. Each list item is a node; the items indented under a node are its children, in order. Every node ends in success or failure, and its parent decides what happens next:',
  '',
  '- **Do in order** runs its children one after another, and fails as soon as one fails.',
  '- **Try in order** tries its children one after another, and succeeds as soon as one succeeds.',
  '- **Do together** runs its children independently, at the same time where you can, and succeeds when all of them succeed.',
  '- **Retry up to N times** runs its child again when it fails, at most N times in all.',
  '- **Repeat until** runs its child again and again until its condition holds.',
  '- **Only while** runs its child only while its condition holds, and abandons it when the condition stops holding.',
  "- **Ask approval before** says what its child is about to do and waits for the user's explicit approval; without it, the node fails.",
  '- **Check** answers its question from the conversation, your memory or a tool result; it succeeds when the answer is yes, and never acts.',
  '- **Do** carries out one piece of work: a tool call, an answer, an edit.',
  '- **Ask the user** asks its question and waits for the answer.',
  '- **Delegate** hands its task to a sub-agent, or follows the behavior file it links to.',
  '',
  'Lines under a node that are not list items are notes: follow them while you carry out that node.',
];

const title = (name: string): string => name.replace(/\s+/g, ' ').trim() || 'Agent';

const written = (name: string, tree: readonly string[]): string =>
  [
    `# ${title(name)}`,
    '',
    'Describe the agent here: who it works for, and what it is for.',
    '',
    ...LEGEND,
    '',
    '## Behavior',
    ...(tree.length ? ['', ...tree] : []),
  ].join(EOL);

/* what a person adds: the start of a tree, with a first question to check and a first step */
export const newExampleFile = (name: string): string =>
  written(name, [
    '- **Do in order:** Handle the request',
    '  - **Try in order:** Understand what is asked',
    '    - **Check:** The request says what is wanted',
    '    - **Ask the user:** What do you want done?',
    '  - **Do:** Carry out the request',
  ]);

/* what the agent's add_item adds, to fill it itself: the legend, and an empty Behavior section */
export const newEmptyFile = (name: string): string => written(name, []);
