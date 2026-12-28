/* What is wrong in an HTML document, which a browser shows without a word of it: an id two elements have, a link to a
   place in the page that is not there, and a picture or a link that leads to a file the project does not have. A script
   or a style sheet that is not there is often one a build makes, and is not said. */
import { type DefaultTreeAdapterTypes, parse } from 'parse5';
import type { Finding, FindingChecks } from '../../../../../../core/platform/service/statement';
import { missingBeside } from '../../../../../../core/platform/service/checking';
import { stated } from '../../../../../../core/platform/fields';

type Element = DefaultTreeAdapterTypes.Element;
type Parent = DefaultTreeAdapterTypes.ParentNode;

/* every element in a part of the page, those in a template too */
const elementsOf = (node: Parent): Element[] =>
  ('content' in node ? node.content : node).childNodes.flatMap(child =>
    'tagName' in child ? [child, ...elementsOf(child)] : [],
  );
const said = (element: Element, name: string): string | undefined =>
  element.attrs.find(attribute => attribute.name === name)?.value;

export const checks: FindingChecks = async ({ text, beside, besideBytes }) => {
  const found: Finding[] = [];
  const wrong = (element: Element, message: string): void => {
    const at = element.sourceCodeLocation;
    found.push(stated({ severity: 'warning' as const, message, line: at?.startLine, column: at?.startCol }));
  };
  const elements = elementsOf(parse(text, { sourceCodeLocationInfo: true }));
  /* a link leads to an id, or to the name an anchor had before there were ids */
  const names = elements.filter(element => element.tagName === 'a').map(element => said(element, 'name') ?? '');
  const ids = new Set<string>();
  for (const element of elements) {
    const id = said(element, 'id') ?? '';
    if (id && ids.has(id)) {
      wrong(element, `the id "${id}" is on another element too, and a link leads to the first alone`);
    }
    ids.add(id);
  }
  const places = new Set(['', 'top', ...names, ...ids]);
  for (const element of elements) {
    const leads = said(element, element.tagName === 'a' ? 'href' : 'src');
    if (leads === undefined || element.tagName === 'script') {
      continue;
    }
    if (element.tagName === 'a' && leads.startsWith('#') && !places.has(leads.slice(1))) {
      wrong(element, `it links to "${leads}", and no element of the page has that id`);
    }
    const gone = await missingBeside(leads, { beside, besideBytes });
    if (gone !== undefined) {
      wrong(element, `<${element.tagName}> leads to ${gone}, which is not in the project`);
    }
  }
  return found;
};
