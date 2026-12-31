/* The spelling of Plicea's own names and text is that of the United States (docs/naming.md): color, center, license,
   gray, labeled. A name that is another's (a format's, a platform's) or that people's files hold keeps its spelling, and
   is listed with why in checks.spelling.json. */

/* each British form, by the part of a name it is, and its form here */
const FORMS = [
  [/colour/, 'color'],
  [/behaviour/, 'behavior'],
  [/neighbour/, 'neighbor'],
  [/favour/, 'favor'],
  [/labour/, 'labor'],
  [/humour/, 'humor'],
  [/centred/, 'centered'],
  [/centring/, 'centering'],
  [/centre/, 'center'],
  [/metre/, 'meter'],
  [/licence/, 'license'],
  [/grey/, 'gray'],
  [/(label|cancel|model|signal|level|total|pedal|travel|panel|channel|tunnel|dial|fuel)l(ed|ing)/, '$1$2'],
  [/analyse(?!s)/, 'analyze'],
  [/analysing/, 'analyzing'],
  [
    /(organ|recogn|central|summar|normal|real|util|capital|initial|serial|visual|special|priorit|minim|maxim|optim|custom|categor|author|standard|synchron|final|general|local|stabil|emphas)is(e|es|ed|ing|ation|ations|er|ers)(?![a-z])/,
    '$1iz$2',
  ],
  [/artefact/, 'artifact'],
  [/learnt/, 'learned'],
  [/whilst/, 'while'],
  [/misspelt/, 'misspelled'],
  [/aluminium/, 'aluminum'],
  [/theatre/, 'theater'],
  [/programme(?![rd])/, 'program'],
];
/* a name, and not the letter of an escape before it, as the n of \\ncolor in a text */
const NAME = /(?<![A-Za-z0-9_$])(?:(?<=\\)[nrtbfv])?([A-Za-z_$][A-Za-z0-9_$]*)/g;
const PART = /[A-Z]+(?![a-z])|[A-Z]?[a-z]+/g;
/* what is another's text, or a person's project: a copy, a fixture, a template */
const NOT_OURS =
  /\/(?:fixtures|corpus|reference|golden|legacy|gen|schemas|cd|templates|schemes)\/|\.generated\.|PROVENANCE\.md(?:$)/;
const READ = /\.(?:tsx?|mts|mjs|cjs|css|md|html)$/;

/** The name as it is spelled here, which is the name itself when nothing of it is British. */
export function spelledHere(name) {
  return name.replace(PART, part => {
    const lower = part.toLowerCase();
    const here = FORMS.reduce((now, [from, to]) => now.replace(from, to), lower);
    if (here === lower) {
      return part;
    }
    if (part === part.toUpperCase()) {
      return here.toUpperCase();
    }
    return part[0] === part[0].toUpperCase() ? here[0].toUpperCase() + here.slice(1) : here;
  });
}

/** What is spelled the British way in these texts, by their paths; `kept` names what keeps its spelling. */
export function spellingIn(texts, kept) {
  const allowed = new Set(Object.values(kept).flatMap(group => group.names ?? []));
  const found = [];
  for (const [file, text] of Object.entries(texts)) {
    if (!READ.test(file) || NOT_OURS.test(file)) {
      continue;
    }
    const seen = new Set();
    for (const [, name] of text.matchAll(NAME)) {
      if (seen.has(name) || allowed.has(name) || name.startsWith('Ifc')) {
        continue;
      }
      seen.add(name);
      const here = spelledHere(name);
      if (here !== name) {
        found.push(
          `${file}: ${name} is spelled ${here} here; a name that is another's or that files hold is listed in scripts/checks.spelling.json (docs/naming.md)`,
        );
      }
    }
  }
  return found;
}
