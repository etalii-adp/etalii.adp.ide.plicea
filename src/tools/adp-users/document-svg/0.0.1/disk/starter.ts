/* What a new SVG drawing starts with: where a person adds one, a small drawing with a shape, a line and a text, to show
   what the designer is for; where the agent adds one, an empty drawing, which it fills itself. */
const EMPTY = '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400" viewBox="0 0 640 400">\n</svg>\n';

export const newExampleFile = (): string =>
  [
    '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400" viewBox="0 0 640 400">',
    '  <title>A hill in the morning</title>',
    '  <rect id="akq0v8dm2h7tw1zc5ynr3xj4sp" width="640" height="400" fill="#dbeafe"/>',
    '  <circle id="a4hs9ye1bk6gm0wq7vt2zn8drx" cx="470" cy="130" r="56" fill="#fbbf24"/>',
    '  <path id="a7rw2cj5xe9np4uf0by8kd1mth" d="M0 300 C120 180 240 180 340 270 S540 340 640 250 L640 400 L0 400 Z" fill="#34a56f"/>',
    '  <text id="a1vz6pf3gq8ls5oa2jx9ec7wny" x="40" y="80" font-family="sans-serif" font-size="32" fill="#1e3a5f">Good morning</text>',
    '</svg>',
    '',
  ].join('\n');

export const newEmptyFile = (): string => EMPTY;
