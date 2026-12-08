/* What can be placed in what, from every tool set: each tool says once what an element of it can be placed in (the
   parents of its disk/tools-relations.yml), and what can be placed in an element of a tool is what names it there.
   The program and the server of the example ask this before an element is added to a level or moved into one, so a
   level never holds what its tool does not allow, whatever its .adp says it takes. */
import { CHILDREN as ADP } from './adp/tools-relations';

const CHILDREN: Readonly<Record<string, readonly string[]>> = { ...ADP };
const bare = (type: string): string => type.replace(/@.*$/, '');

/* whether an element of one tool can be placed in an element of another, by the types of their kinds with or without
   a version. A tool that no set names is held to nothing here: what it is placed in is not this catalogue's to say. */
export function placedIn(parent: string, child: string): boolean {
  const [holder, held] = [bare(parent), bare(child)];
  if (!Object.hasOwn(CHILDREN, holder) || !Object.hasOwn(CHILDREN, held)) return true;
  return CHILDREN[holder].includes(held);
}
