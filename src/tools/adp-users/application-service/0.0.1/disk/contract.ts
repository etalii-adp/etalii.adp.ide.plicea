/* What the services of the New Project wizard's templates agree on: the shapes that go in and out of them, and calls that
   try every endpoint, with what each answer has to be. */

/* a schema (data-schema): a line for each field, with what it is and whether it has to be there */
const schema = (
  ...fields: ReadonlyArray<readonly [name: string, type: string, required: boolean, constraint?: string]>
) => ({
  fields: fields.map(([name, type, required, constraint = '']) => [name, type, required, constraint, '']),
  settings: { format: 'JSON', version: '1', compat: 'Backward' },
});

export const TASK = schema(
  ['id', 'string', true, 'unique'],
  ['title', 'string', true],
  ['due', 'date', false],
  ['done', 'boolean', true],
);
export const NEW_TASK = schema(['title', 'string', true], ['due', 'date', false]);

/** The calls of a REST client that try a service at a port of this computer: its document (NetDocument of the library of
    the network clients), whose shape is not named here, since a service needs no network client. */
export const calls = (port: string): { client: number; requests: object[]; variables: object[] } => ({
  client: 1,
  requests: [
    {
      id: 'ebuoo5l2sy4smj504hxi92h8v',
      name: 'Is it there',
      url: '{{service}}/health',
      checks: [
        { id: '851akr44vfardp8g1r6ed9p6h', of: 'status', is: 'equals', value: '200' },
        { id: '4dl50wrqmruizo9313xqyxe98', of: 'json', at: 'status', is: 'equals', value: 'ok' },
      ],
    },
    {
      id: '59m3wtlu7p9tnf1poxfelg09y',
      name: 'Which tasks are there',
      url: '{{service}}/api/tasks',
      checks: [{ id: 'cfv9fm3ogo0njkbtb3zrw5vx9', of: 'status', is: 'equals', value: '200' }],
    },
    {
      id: '63cu5xn2obg6ppv4fnm2qyeno',
      name: 'Add a task',
      method: 'POST',
      url: '{{service}}/api/tasks',
      send: 'json',
      body: '{\n  "title": "Call the plumber",\n  "due": "2030-05-01"\n}',
      checks: [
        { id: '587qk2p9z4ncbmf76jke7ieu6', of: 'status', is: 'equals', value: '201' },
        { id: '0k64qwajfru8pqhg1m54rzthl', of: 'json', at: 'title', is: 'equals', value: 'Call the plumber' },
      ],
    },
    {
      id: '1fm7vtqued2py1a8d1088ahq0',
      name: 'A task without a title is refused',
      method: 'POST',
      url: '{{service}}/api/tasks',
      send: 'json',
      body: '{ "title": "" }',
      checks: [
        { id: '11x9jjj39riynb6rejpejiczm', of: 'status', is: 'equals', value: '400' },
        { id: 'bvodxegiyd518oltj0f2adj06', of: 'json', at: 'error', is: 'equals', value: 'A task needs a title.' },
      ],
    },
  ],
  variables: [{ id: 'cuj6mtpebfm9a6cjnzdvha2j5', name: 'service', value: `http://localhost:${port}` }],
});
