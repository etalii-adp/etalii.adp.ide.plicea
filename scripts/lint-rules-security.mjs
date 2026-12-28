/* Our own lint rules (lint-rules.mjs) for what SonarQube calls a security hotspot: who may read a file, what goes over
   the network as plain text, what can be guessed, and which program is started. */
import { isSaid } from './lint-rules-shared.mjs';

const CHMOD = new Set(['chmod', 'chmodSync', 'fchmod', 'fchmodSync', 'lchmod', 'lchmodSync']);

/* A file is its owner's: nobody else on the computer is given a right to it (Sonar's S2612). */
const ownersMode = {
  create: context => ({
    CallExpression(node) {
      const { callee } = node;
      const name = callee.type === 'MemberExpression' ? callee.property.name : callee.name;
      if (!CHMOD.has(name)) {
        return;
      }
      const mode = node.arguments[1];
      if (mode?.type !== 'Literal') {
        return;
      }
      const bits = typeof mode.value === 'string' ? Number.parseInt(mode.value, 8) : mode.value;
      if (bits % 8 !== 0) {
        context.report({ node: mode, message: 'Give rights to the owner of the file alone, as 0o700 or 0o600.' });
      }
    },
  }),
};

/* The hosts whose http addresses are only names (namespaces and vocabularies), those kept for documentation, and this
   computer. */
const ONLY_A_NAME =
  /^(?:localhost|127(?:\.\d+){3}|\[::1\]|(?:[\w-]+\.)*example\.(?:com|net|org)|(?:[\w-]+\.)*w3\.org|(?:[\w-]+\.)*(?:purl|xmlns|json-schema|schema|json-ld)\.(?:org|com)|schemas\.(?:openxmlformats\.org|microsoft\.com|xmlsoap\.org)|(?:[\w-]+\.)*(?:opengis\.net|topografix\.com|apache\.org))$/i;

/* What is asked over http can be read and changed on its way (Sonar's S5332). An address that is only a name, as that
   of a namespace, says NOSONAR and the reason in a comment on its line. */
const noPlainHttp = {
  create: context => ({
    Literal(node) {
      if (typeof node.value !== 'string') {
        return;
      }
      const host = /^\s*(?:http|ftp|telnet):\/\/(\[[^\]]*\]|[^\s/:?#]+)/i.exec(node.value)?.[1];
      if (host && !ONLY_A_NAME.test(host) && !isSaid(context, node)) {
        context.report({ node, message: 'Use https, or say with NOSONAR that this address is never opened.' });
      }
    },
  }),
};

/* the words that say a module keeps something secret or proves who somebody is */
const SECRET =
  /(?:^|_)(?:aes|auth|cipher|crypto|decrypt|encrypt|encryption|hmac|iv|nonce|password|salt|secret|security|signature|token)(?:_|$)/;
const wordsOf = name => name.replaceAll(/(?<=[a-z\d])(?=[A-Z])/g, '_').toLowerCase();

/* What Math.random gives can be worked out from what it gave before (Sonar's S2245). It is for what is only drawn, and
   never in a module that deals with secrets. */
const noGuessedSecret = {
  create(context) {
    const drawn = [];
    let isSecret = false;
    return {
      Identifier(node) {
        isSecret ||= SECRET.test(wordsOf(node.name));
      },
      'CallExpression[callee.object.name="Math"][callee.property.name="random"]'(node) {
        drawn.push(node);
      },
      'Program:exit'() {
        for (const node of isSecret ? drawn : []) {
          context.report({ node, message: 'Take this from crypto.getRandomValues(): Math.random() can be guessed.' });
        }
      },
    };
  },
};

const STARTS = new Set(['exec', 'execSync', 'spawn', 'spawnSync', 'execFile', 'execFileSync', 'fork']);

/* A program started by its bare name is whichever one the PATH finds first (Sonar's S4036). */
const wholeProgramPath = {
  create(context) {
    /* what the module calls the functions of node:child_process, and the module itself */
    const functions = new Set();
    const modules = new Set();
    return {
      ImportDeclaration(node) {
        if (!/^(?:node:)?child_process$/.test(node.source.value)) {
          return;
        }
        for (const one of node.specifiers) {
          if (one.type !== 'ImportSpecifier') {
            modules.add(one.local.name);
          } else if (STARTS.has(one.imported.name)) {
            functions.add(one.local.name);
          }
        }
      },
      CallExpression(node) {
        const { callee } = node;
        const isStart =
          callee.type === 'MemberExpression'
            ? modules.has(callee.object.name) && STARTS.has(callee.property.name)
            : functions.has(callee.name);
        const [program] = node.arguments;
        if (isStart && typeof program?.value === 'string' && !/^(?:\.{0,2}[\\/]|[A-Za-z]:\\)/.test(program.value)) {
          context.report({
            node: program,
            message: 'Start this by its whole path: programOf or runProgram of scripts/programs.mjs finds it.',
          });
        }
      },
    };
  },
};

/* a name a secret goes by where it is compared, whatever it holds: the scanners go by the name alone */
const SECRET_NAME = /^(?:pass|passwd|api|auth|hash|(?:.*[a-z_])?(?:password|secret|token|api_?key))$/i;
const secretNamed = side => {
  const read = side.type === 'ChainExpression' ? side.expression : side;
  return read.type === 'Identifier' && SECRET_NAME.test(read.name);
};
/* whether there is a value, and which of its two a yes or no is, tell nothing of a secret */
const isPlain = side =>
  (side.type === 'Identifier' && side.name === 'undefined') ||
  (side.type === 'Literal' && (side.value === null || typeof side.value === 'boolean'));

/* How long an ordinary comparison takes tells how much of a guess was right (Aikido's ts_node_timing_attack). */
const secretInSteadyTime = {
  create: context => ({
    'BinaryExpression[operator=/^[!=]==?$/]'(node) {
      const sides = [node.left, node.right];
      if (sides.some(secretNamed) && !sides.some(isPlain)) {
        context.report({
          node,
          message:
            'Compare a secret, a token or a hash with sameText (src/core/platform/texts/same-text.ts); what is none of these gets a name that says what it is.',
        });
      }
    },
  }),
};

/* what reads a text as markup, by the member it is set or called as */
const MARKUP_SET = new Set(['innerHTML', 'outerHTML', 'srcdoc']);
const MARKUP_CALLED = new Set(['insertAdjacentHTML', 'setHTMLUnsafe', 'parseHTMLUnsafe', 'createContextualFragment']);
const HTML_AS_TEXT =
  'What is written as markup runs what is in it (ADP-SECURITY-004): draw a template with draw() of portal/dom.ts, or set textContent.';
const memberName = node =>
  node.type !== 'MemberExpression'
    ? undefined
    : node.computed
      ? node.property.type === 'Literal' && node.property.value
      : node.property.name;
/* A page is drawn from templates, which write every value as text. Nothing sets the markup of an element. */
const noHtmlAsText = {
  create: context => ({
    AssignmentExpression(node) {
      if (MARKUP_SET.has(memberName(node.left))) {
        context.report({ node: node.left, message: HTML_AS_TEXT });
      }
    },
    CallExpression(node) {
      const name = memberName(node.callee);
      const isDocument = node.callee.type === 'MemberExpression' && /^(?:document|doc)$/.test(node.callee.object.name);
      if (MARKUP_CALLED.has(name) || (isDocument && (name === 'write' || name === 'writeln'))) {
        context.report({ node: node.callee, message: HTML_AS_TEXT });
      }
    },
  }),
};

export const securityRules = {
  'no-html-as-text': noHtmlAsText,
  'no-guessed-secret': noGuessedSecret,
  'no-plain-http': noPlainHttp,
  'owners-mode': ownersMode,
  'secret-in-steady-time': secretInSteadyTime,
  'whole-program-path': wholeProgramPath,
};
