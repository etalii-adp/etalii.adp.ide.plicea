/* Reads the text of the requirements into its items and requirements, with what is wrong with it. */
import {
  ASSESSMENT_KINDS,
  ASSESSMENT_LINE,
  type Assessment,
  BLANKS,
  BULLET,
  type Body,
  DED,
  ENVELOPE,
  ENVELOPE_LINE,
  type Entry,
  type Frame,
  ITEM_LINE,
  ITEM_WORD,
  LINKS_LINE,
  MARK_LINE,
  ORIGIN,
  REFERENCE,
  REQUIREMENT_LINE,
  REQUIREMENT_WORD,
  type Severity,
  columnOf,
  countOf,
  linesOf,
  lowerAscii,
  numberOf,
  outdented,
  outline,
  sameName,
  titleAndWords,
  wordsOf,
} from './body';
import { nth, present } from '../../../../../core/platform/present';

/* Reads the text of a requirement document. */
export function readBody(text: string): Body {
  const lines = linesOf(text);
  const eol = lines.find(line => line.eol)?.eol ?? '\r\n';
  const body: Body = {
    lines,
    eol,
    readOnly: '',
    mark: null,
    title: '',
    links: new Map(),
    linksAt: -1,
    requirementsAt: -1,
    requirementsEnd: -1,
    assessmentsAt: -1,
    assessmentsEnd: -1,
    entries: [],
    assessments: [],
    findings: [],
  };
  const found = (code: string, severity: Severity, message: string, line: number, entry = ''): void =>
    void body.findings.push({ code, severity, message, line: line + 1, entry });

  const envelope = ENVELOPE_LINE.exec(lines[0]?.text ?? '');
  if (!envelope) {
    body.readOnly = `This file is no requirement document: its first line is not ${ENVELOPE}`;
    found('std.unparseable', 'error', body.readOnly, 0);
    return body;
  }
  if (envelope[3] !== ORIGIN) {
    body.readOnly = `This file names the designer ${envelope[3]}, not ${ORIGIN}.`;
    found('std.unparseable', 'error', body.readOnly, 0);
    return body;
  }
  if (Number(envelope[1]) > nth(DED, 0) || (Number(envelope[1]) === DED[0] && Number(envelope[2]) > nth(DED, 1))) {
    body.readOnly = `This file is written in DED ${envelope[1]}.${envelope[2]}, which is later than this designer reads; it is shown and not changed.`;
  }

  const mark = MARK_LINE.exec(lines[1]?.text ?? '');
  if (mark) {
    body.mark = { line: 1, lastItem: mark[1] ?? '', lastRequirement: mark[2] ?? '' };
  }

  const { fenced, headings } = outline(lines);
  body.title = headings.find(heading => heading.level === 1)?.text ?? '';
  const sectionOf = (name: string): [number, number] => {
    const at = headings.findIndex(heading => lowerAscii(heading.text) === name);
    if (at < 0) {
      return [-1, -1];
    }
    const next = headings.slice(at + 1).find(heading => heading.level <= nth(headings, at).level);
    return [nth(headings, at).line, next ? next.line : lines.length];
  };
  [body.requirementsAt, body.requirementsEnd] = sectionOf('requirements');
  [body.assessmentsAt, body.assessmentsEnd] = sectionOf('assessments');
  const proseEnd = body.requirementsAt < 0 ? lines.length : body.requirementsAt;
  for (let at = 1; at < proseEnd && body.linksAt < 0; at++) {
    const links = fenced[at] ? null : LINKS_LINE.exec(nth(lines, at).text);
    if (!links) {
      continue;
    }
    body.linksAt = at;
    for (const pair of nth(links, 1).trim().split(/\s+/).filter(Boolean)) {
      const [number = '', id] = pair.split('=');
      if (id !== undefined) {
        body.links.set(number, id);
      }
    }
  }

  /* the bullets under Requirements */
  const frames: Frame[] = [];
  const all: Frame[] = [];
  const touch = (at: number): void => {
    frames.forEach(frame => void (frame.last = at));
  };
  for (let at = body.requirementsAt + 1; at < body.requirementsEnd && body.requirementsAt >= 0; at++) {
    const line = nth(lines, at).text;
    if (line.trim() === '') {
      continue;
    }
    const bullet = fenced[at] ? null : BULLET.exec(line);
    const column = columnOf(present(/^[ \t]*/.exec(line), '/^[ \\t]*/.exec(line)')[0]);
    while (frames.length && nth(frames, frames.length - 1).column >= column) {
      frames.pop();
    }
    const top = frames[frames.length - 1];
    if (!bullet) {
      if (!top) {
        continue;
      }
      if (top.entry && !top.nested) {
        top.described = at;
      }
      touch(at);
      continue;
    }
    if (top) {
      top.nested = true;
    }
    const frame: Frame = { column, entry: null, nested: false, first: at, last: at, described: at };
    touch(at);
    frames.push(frame);
    /* what is nested in a bullet that is not read is kept with it, and not read either */
    if (top && !top.entry) {
      continue;
    }
    const item = ITEM_LINE.exec(nth(bullet, 4));
    const requirement = item ? null : REQUIREMENT_LINE.exec(nth(bullet, 4));
    const read = item ?? requirement;
    if (!read) {
      found(
        'std.unreadableEntry',
        'error',
        'This bullet is neither an item (ITEM-) nor a requirement (REQ-) with a title; it is kept as it is.',
        at,
      );
      continue;
    }
    if (top?.entry && !top.entry.item) {
      found(
        'std.containment',
        'error',
        `This bullet is nested in the requirement ${top.entry.number}, which holds nothing; it is kept as it is.`,
        at,
      );
      continue;
    }
    const said = titleAndWords(nth(read, 2), item ? ITEM_WORD : REQUIREMENT_WORD);
    const words = wordsOf(said.words);
    const entry: Entry = {
      item: !!item,
      number: nth(read, 1),
      placeholder: nth(read, 1).endsWith('-NEW'),
      id: '',
      title: said.title,
      words,
      tags: words.filter(word => word.kind === 'tag').map(word => word.name),
      category: words.find(word => word.kind === 'category')?.name,
      state: words.find(word => word.kind === 'state')?.name,
      description: '',
      line: at,
      indent: nth(bullet, 1),
      column,
      marker: nth(bullet, 2),
      gap: nth(bullet, 3),
      textColumn: column + 1 + columnOf(nth(bullet, 3)),
      ownEnd: at + 1,
      end: at + 1,
      parent: top?.entry ?? null,
    };
    frame.entry = entry;
    all.push(frame);
    body.entries.push(entry);
  }
  const seen = new Set<string>();
  for (const frame of all) {
    const entry = present(frame.entry, 'frame.entry');
    entry.end = frame.last + 1;
    entry.ownEnd = frame.described + 1;
    entry.description = lines
      .slice(entry.line + 1, entry.ownEnd)
      .map(line => outdented(line.text, entry.textColumn).trimEnd())
      .join('\n');
    const usable = !entry.placeholder && !seen.has(entry.number);
    entry.id = usable ? entry.number : `line/${entry.line + 1}`;
    if (usable) {
      seen.add(entry.number);
    }
  }
  /* the number a placeholder gets with the next change, counted on from the last one of its kind */
  const last = { item: countOf(body.mark?.lastItem), requirement: countOf(body.mark?.lastRequirement) };
  for (const entry of body.entries) {
    const kind = entry.item ? 'item' : 'requirement';
    last[kind] = Math.max(last[kind], countOf(entry.number));
  }
  for (const entry of body.entries) {
    if (entry.placeholder) {
      const next = ++last[entry.item ? 'item' : 'requirement'];
      found(
        'std.missingId',
        'warning',
        `${numberOf(entry.item, next)} is numbered when the document is next changed: the file holds ${entry.number}.`,
        entry.line,
        entry.id,
      );
    } else if (entry.id !== entry.number) {
      found(
        'std.duplicateId',
        'warning',
        `Another entry already has the id '${entry.number}'; this one is addressed by its place.`,
        entry.line,
        entry.id,
      );
    }
    if (!entry.item && !entry.parent) {
      found(
        'std.containment',
        'error',
        `${entry.number} stands in no item: a requirement stands in an item.`,
        entry.line,
        entry.id,
      );
    }
    if (entry.title === '') {
      found('std.required', 'error', `${entry.number} has no title.`, entry.line, entry.id);
    }
    for (const reference of entry.description.matchAll(REFERENCE)) {
      if (!seen.has(nth(reference, 1))) {
        found(
          'std.mentions',
          'warning',
          `${reference[1]} names no item or requirement of this document.`,
          entry.line,
          entry.id,
        );
      }
    }
  }

  /* the bullets under Assessments */
  let open: Assessment | null = null;
  let described = -1;
  const close = (): void => {
    if (!open) {
      return;
    }
    open.end = described + 1;
    open.detail = lines
      .slice(open.line + 1, open.end)
      .map(line => outdented(line.text, present(open, 'open').textColumn).trimEnd())
      .join('\n');
    open = null;
  };
  let skipped = -1;
  for (let at = body.assessmentsAt + 1; at < body.assessmentsEnd && body.assessmentsAt >= 0; at++) {
    const line = nth(lines, at).text;
    if (line.trim() === '') {
      continue;
    }
    const column = columnOf(present(/^[ \t]*/.exec(line), '/^[ \\t]*/.exec(line)')[0]);
    if (open && column > open.column) {
      described = at;
      continue;
    }
    if (skipped >= 0 && column > skipped) {
      continue;
    }
    close();
    skipped = -1;
    const bullet = fenced[at] ? null : BULLET.exec(line);
    if (!bullet) {
      continue;
    }
    const read = ASSESSMENT_LINE.exec(nth(bullet, 4));
    if (!read) {
      skipped = column;
      found(
        'std.unreadableEntry',
        'error',
        'This bullet is no assessment: a kind (Question, Remark, Warning or Idea), the number it is about, a colon and its text. It is kept as it is.',
        at,
      );
      continue;
    }
    open = {
      id: `assessment/${body.assessments.length}`,
      kind: present(
        ASSESSMENT_KINDS.find(kind => sameName(kind, nth(read, 2))),
        'ASSESSMENT_KINDS.find(kind => sameName(kind, read[2]))',
      ),
      about: nth(read, 3),
      text: nth(read, 4).replace(BLANKS, ''),
      detail: '',
      resolved: read[1] === 'x' || read[1] === 'X',
      box: read[1] ?? null,
      line: at,
      indent: nth(bullet, 1),
      column,
      marker: nth(bullet, 2),
      gap: nth(bullet, 3),
      textColumn: column + 1 + columnOf(nth(bullet, 3)),
      end: at + 1,
    };
    described = at;
    body.assessments.push(open);
  }
  close();
  for (const assessment of body.assessments) {
    if (!seen.has(assessment.about)) {
      found(
        'std.mentions',
        'warning',
        `${assessment.about} names no item or requirement of this document.`,
        assessment.line,
      );
    }
    for (const reference of `${assessment.text}\n${assessment.detail}`.matchAll(REFERENCE)) {
      if (!seen.has(nth(reference, 1))) {
        found(
          'std.mentions',
          'warning',
          `${reference[1]} names no item or requirement of this document.`,
          assessment.line,
        );
      }
    }
  }
  body.findings.sort((a, b) => a.line - b.line);
  return body;
}
