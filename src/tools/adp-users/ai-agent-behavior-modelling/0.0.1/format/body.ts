/* The behavior tree of a Markdown file, as the standalone IDE's diagram etalii/agent-behavior-modelling reads it
   (etalii.adp definitions/diagrams/agent-behavior-modelling.md, "The file format"): the first bullet list under the
   first heading whose text is Behavior or Behaviour, at any level and in any case, up to the next heading of that
   level or above. Each item is a node, written `- **<Keyword>:** <label>`; the items indented under it are its
   children, in order; the lines indented under it that are no items are its notes. A node is known by its place in
   the tree (1, 1.2, 1.2.1): nothing is written into the file to name it, because the agent reads everything that is.

   Everything outside the list is the author's, the title, the prose about the agent, other sections and code blocks,
   and is neither read nor touched: a file read and written without a change comes back byte for byte. A hand-written
   list that breaks a rule still reads, and what is wrong with it is said (findingsOf).

   Plicea alone keeps one line more, the line of links at the end of the file (`<!-- links: 1.2=<id> -->`), which says
   which nodes are linked with items of other documents, by the id they share. Nothing here knows a page, a disk or
   Plicea's other parts. */
import {
  type AbmNode,
  type Behavior,
  CLOSING,
  type Finding,
  HEADING,
  ITEM,
  columnOf,
  fencedLines,
  isBehavior,
  outdented,
  readLinks,
  readText,
} from './abm-shapes';
import { nth, present } from '../../../../../core/platform/present';
import { DEFAULT_ATTEMPTS, type Family, type KindId, counted, familyOf, keywordOf } from './kinds';

/* the lines of a text, with and without their endings, and the ending it writes new lines with */
export function linesOf(text: string): { raw: string[]; lines: string[]; eol: string } {
  const raw = text.split('\n');
  const lines = raw.map(line => line.replace(/\r$/, ''));
  return { raw, lines, eol: text.includes('\r\n') ? '\r\n' : '\n' };
}

/* the tree of a Markdown file. It never throws. */
export function readBehavior(text: string): Behavior {
  const { raw, lines, eol } = linesOf(text);
  const fenced = fencedLines(lines);
  const { links, line: linksLine } = readLinks(lines);
  const empty = (section: number | undefined, sectionEnd: number): Behavior => ({
    lines,
    raw,
    eol,
    nodes: [],
    byId: new Map(),
    roots: [],
    section,
    sectionEnd,
    listIndent: 0,
    links,
    linksLine,
  });
  let section: number | undefined;
  let level = 0;
  for (let at = 0; at < lines.length; at++) {
    const heading = fenced[at] ? null : HEADING.exec(nth(lines, at));
    if (heading && isBehavior(nth(heading, 2).trimEnd().replace(CLOSING, '').trimEnd())) {
      section = at;
      level = nth(heading, 1).length;
      break;
    }
  }
  if (section === undefined) {
    return empty(undefined, lines.length - 1);
  }
  let sectionEnd = lines.length - 1;
  for (let at = section + 1; at < lines.length; at++) {
    const heading = fenced[at] ? null : HEADING.exec(nth(lines, at));
    if (heading && nth(heading, 1).length <= level) {
      sectionEnd = at - 1;
      break;
    }
  }
  let listStart = -1;
  for (let at = section + 1; at <= sectionEnd; at++) {
    if (!fenced[at] && ITEM.test(nth(lines, at))) {
      listStart = at;
      break;
    }
  }
  if (listStart < 0) {
    return empty(section, sectionEnd);
  }

  const base = columnOf(nth(lines, listStart));
  const raws: Array<{ line: number; match: RegExpExecArray; notes: number[] }> = [];
  for (let at = listStart; at <= sectionEnd; at++) {
    const line = nth(lines, at);
    /* a blank line inside a list is a loose list, not its end */
    if (!line.trim()) {
      continue;
    }
    if (at === linksLine) {
      break;
    }
    const item = ITEM.exec(line);
    if (item && columnOf(line) >= base) {
      raws.push({ line: at, match: item, notes: [] });
      continue;
    }
    if (columnOf(line) > base && raws.length) {
      nth(raws, raws.length - 1).notes.push(at);
      continue;
    }
    /* a line at the list's own column that is no item ends the list */
    break;
  }

  const parents: number[] = [];
  const childCounts = raws.map(() => 0);
  const ids: string[] = [];
  const stack: number[] = [];
  let rootCount = 0;
  raws.forEach((one, at) => {
    const indent = columnOf(one.match[0]);
    while (stack.length && columnOf(nth(raws, nth(stack, stack.length - 1)).match[0]) >= indent) {
      stack.pop();
    }
    if (!stack.length) {
      parents.push(-1);
      ids.push(String(++rootCount));
    } else {
      const parent = nth(stack, stack.length - 1);
      parents.push(parent);
      const place = nth(childCounts, parent) + 1;
      childCounts[parent] = place;
      ids.push(`${ids[parent]}.${place}`);
    }
    stack.push(at);
  });
  /* a node's last line: its notes, then whatever its last descendant reaches */
  const ends = raws.map(one => (one.notes.length ? nth(one.notes, one.notes.length - 1) : one.line));
  for (let at = raws.length - 1; at >= 0; at--) {
    if (nth(parents, at) >= 0) {
      ends[nth(parents, at)] = Math.max(nth(ends, nth(parents, at)), nth(ends, at));
    }
  }

  const nodes: AbmNode[] = raws.map((one, at) => {
    const indent = columnOf(one.match[0]);
    const content = indent + 1 + widthOf(nth(one.match, 4), indent + 1);
    const read = readText(nth(one.match, 5).trimEnd());
    const notes = one.notes.length
      ? lines
          .slice(one.notes[0], nth(one.notes, one.notes.length - 1) + 1)
          .map(line => outdented(line, content).trimEnd())
          .join('\n')
          .replace(/^\n+|(?<!\n)\n+$/g, '')
      : '';
    return {
      id: nth(ids, at),
      kind: read.kind,
      label: read.label,
      attempts: read.attempts,
      notes,
      keyword: read.keyword,
      keywordText: read.keywordText,
      line: one.line,
      notesFrom: one.notes.length ? nth(one.notes, 0) : -1,
      notesTo: one.notes.length ? nth(one.notes, one.notes.length - 1) : -1,
      end: nth(ends, at),
      indent,
      content,
      marker: nth(one.match, 3),
      parent: nth(parents, at) >= 0 ? ids[nth(parents, at)] : undefined,
      children: raws.flatMap((_, child) => (parents[child] === at ? [nth(ids, child)] : [])),
    };
  });
  return {
    lines,
    raw,
    eol,
    nodes,
    byId: new Map(nodes.map(node => [node.id, node])),
    roots: nodes.filter(node => !node.parent),
    section,
    sectionEnd,
    listIndent: base,
    links,
    linksLine,
  };
}

function widthOf(blanks: string, start: number): number {
  let column = start;
  for (const character of blanks) {
    column += character === '\t' ? 4 - (column % 4) : 1;
  }
  return column - start;
}

/* the children of a node, as nodes */
export const childrenOf = (behavior: Behavior, node: AbmNode): AbmNode[] =>
  node.children.map(id => present(behavior.byId.get(id), 'behavior.byId.get(id)'));

/* the keyword a node is drawn with: its kind's, a Retry's count included */
export const keywordOfNode = (node: AbmNode): string => keywordOf(node.kind, node.attempts);

/* whether a node can take one more child */
export function takesAnotherChild(node: AbmNode): boolean {
  const family = familyOf(node.kind);
  return family === 'composite' || (family === 'decorator' && node.children.length === 0);
}

/* why a node cannot become a kind, for the children it has; null where it can */
export function whyNotKind(node: AbmNode, kind: KindId, attempts = DEFAULT_ATTEMPTS): string | null {
  const family: Family = familyOf(kind);
  if (family === 'leaf' && node.children.length) {
    return `"${keywordOf(kind, attempts)}" holds no children, and this node has ${counted(node.children.length, 'child', 'children')}.`;
  }
  if (family === 'decorator' && node.children.length > 1) {
    return `"${keywordOf(kind, attempts)}" holds exactly one child, and this node has ${node.children.length}.`;
  }
  return null;
}

/* a label cut to sixty characters, as a finding names a node */
export const shorten = (text: string): string => (text.length <= 60 ? text : text.slice(0, 57) + '...');

/* What an agent following the tree would trip over (the definition's constraints, in their order: the item without a
   keyword first, then more than one root, then the rest by their node's line), and, where there is no tree, that there
   is none. A file that breaks a rule still reads and still draws. */
export function findingsOf(behavior: Behavior): Finding[] {
  const found: Finding[] = [];
  for (const node of behavior.nodes) {
    if (!node.keyword) {
      found.push({
        code: 'abm.no-keyword',
        severity: 'warning',
        message: `"${shorten(node.label)}" has no keyword, so it is read as a Do. Start it with one, such as **Do:** or **Check:**.`,
        line: node.line,
        node: node.id,
      });
    }
  }
  if (behavior.roots.length > 1) {
    found.push({
      code: 'abm.several-roots',
      severity: 'warning',
      message: `The tree has ${behavior.roots.length} roots, and an agent starts at one. Put them under a Do in order or a Try in order to say how they relate.`,
      line: nth(behavior.roots, 1).line,
      node: nth(behavior.roots, 1).id,
    });
  }
  for (const node of behavior.nodes) {
    const family = familyOf(node.kind);
    const count = node.children.length;
    const keyword = keywordOfNode(node);
    if (family === 'leaf' && count) {
      found.push({
        code: 'abm.leaf-with-children',
        severity: 'error',
        message: `"${keyword}: ${node.label}" holds no children, but has ${count}. Make it a Do in order, or move them out.`,
        line: node.line,
        node: node.id,
      });
    }
    if (family === 'decorator' && count !== 1) {
      found.push({
        code: 'abm.decorator-children',
        severity: 'error',
        message: `"${keyword}" wraps exactly one child, but has ${count}.${count > 1 ? ' Put them under a Do in order first.' : ' Add the node it applies to beneath it.'}`,
        line: node.line,
        node: node.id,
      });
    }
    if (family === 'composite' && !count) {
      found.push({
        code: 'abm.empty-composite',
        severity: 'warning',
        message: `"${keyword}: ${node.label}" has no children, so it has nothing to run.`,
        line: node.line,
        node: node.id,
      });
    }
    if (node.kind === 'retry' && node.attempts < 1) {
      found.push({
        code: 'abm.no-attempts',
        severity: 'error',
        message: 'A Retry that allows no attempt never runs its child.',
        line: node.line,
        node: node.id,
      });
    }
  }
  if (behavior.section === undefined) {
    found.push({
      code: 'abm.no-behavior',
      severity: 'info',
      message: 'This file has no Behavior heading, so there is no behavior tree to draw. Add a node to start one.',
      line: 0,
    });
  } else if (!behavior.nodes.length) {
    found.push({
      code: 'abm.no-behavior',
      severity: 'info',
      message: 'The Behavior section holds no list yet. Add a node to start the tree.',
      line: behavior.section,
    });
  }
  return found;
}
