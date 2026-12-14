/* A Markdown text shown as it reads, for every tool that shows one: the documents of a Spec Kit project (etalii.adp
   spec 112, research R4) and the prompts of a prompt queue. Its blocks are drawn as elements, and never its HTML, so
   nothing it holds runs or reaches out; the headings give a table of contents, and a link is handed to the tool. */
import type { ComponentChildren, VNode } from 'preact';
import { fromMarkdown } from 'mdast-util-from-markdown';
import { frontmatterFromMarkdown } from 'mdast-util-frontmatter';
import { gfmFromMarkdown } from 'mdast-util-gfm';
import { frontmatter } from 'micromark-extension-frontmatter';
import { gfm } from 'micromark-extension-gfm';
import type { Nodes, Root } from 'mdast';

/* a heading of a document: its depth, its text, and the id it is found by */
export interface Heading {
  readonly depth: number;
  readonly text: string;
  readonly id: string;
}

export const treeOf = (text: string): Root =>
  fromMarkdown(text, {
    extensions: [gfm(), frontmatter()],
    mdastExtensions: [gfmFromMarkdown(), frontmatterFromMarkdown()],
  });

/* the text of a node, as a heading's or a link's words */
const plain = (node: Nodes): string =>
  'value' in node && typeof node.value === 'string'
    ? node.value
    : 'children' in node
      ? (node.children as Nodes[]).map(plain).join('')
      : '';
const idOf = (text: string): string =>
  'h-' +
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/* the headings of a document, as its table of contents lists them */
export function headingsOf(tree: Root): Heading[] {
  const seen = new Map<string, number>();
  const found: Heading[] = [];
  for (const node of tree.children)
    if (node.type === 'heading') {
      const text = plain(node);
      const id = idOf(text);
      const times = seen.get(id) ?? 0;
      seen.set(id, times + 1);
      found.push({ depth: node.depth, text, id: times ? `${id}-${times}` : id });
    }
  return found;
}

/* A document drawn from its tree; a link is followed by follow, which says whether it led somewhere in the project.
   With breaks, a line break inside a paragraph is drawn as one, as a conversation reads, rather than as a space. */
export function Markdown(props: { tree: Root; follow: (address: string) => void; breaks?: boolean }): VNode {
  const ids = headingsOf(props.tree).map(one => one.id);
  let heading = 0;
  const draw = (node: Nodes, key: number): ComponentChildren => {
    const inner = (): ComponentChildren =>
      'children' in node ? (node.children as Nodes[]).map((child, at) => draw(child, at)) : null;
    switch (node.type) {
      case 'root':
        return inner();
      case 'heading': {
        const Tag = `h${Math.min(node.depth + 1, 6)}` as 'h2';
        return (
          <Tag key={key} id={ids[heading++]} class="mdv-h">
            {inner()}
          </Tag>
        );
      }
      case 'paragraph':
        return <p key={key}>{inner()}</p>;
      case 'text':
        return props.breaks && node.value.includes('\n')
          ? node.value.split('\n').flatMap((line, at) => (at ? [<br key={`${key}-${at}`} />, line] : [line]))
          : node.value;
      case 'emphasis':
        return <em key={key}>{inner()}</em>;
      case 'strong':
        return <strong key={key}>{inner()}</strong>;
      case 'delete':
        return <s key={key}>{inner()}</s>;
      case 'inlineCode':
        return <code key={key}>{node.value}</code>;
      case 'break':
        return <br key={key} />;
      case 'code':
        return (
          <pre key={key}>
            <code>{node.value}</code>
          </pre>
        );
      case 'blockquote':
        return <blockquote key={key}>{inner()}</blockquote>;
      case 'thematicBreak':
        return <hr key={key} />;
      case 'list': {
        const items = node.children.map((child, at) => draw(child, at));
        return node.ordered ? (
          <ol key={key} start={node.start ?? 1}>
            {items}
          </ol>
        ) : (
          <ul key={key}>{items}</ul>
        );
      }
      case 'listItem': {
        /* a single paragraph of an item is drawn without its margins, as a list reads */
        const only = node.children.length === 1 && node.children[0].type === 'paragraph';
        const body = only
          ? (node.children[0] as Extract<Nodes, { type: 'paragraph' }>).children.map((child, at) => draw(child, at))
          : inner();
        return (
          <li key={key} class={node.checked === null || node.checked === undefined ? undefined : 'mdv-check'}>
            {node.checked === null || node.checked === undefined ? null : (
              <input type="checkbox" checked={node.checked} disabled />
            )}
            {body}
          </li>
        );
      }
      case 'link':
        return (
          <a
            key={key}
            href={node.url}
            title={node.title ?? node.url}
            onClick={(event: MouseEvent) => {
              event.preventDefault();
              props.follow(node.url);
            }}
          >
            {inner()}
          </a>
        );
      case 'image':
        return <span key={key}>{node.alt ?? ''}</span>;
      case 'table': {
        const [head, ...rows] = node.children;
        return (
          <table key={key} class="mdv-table">
            <thead>
              <tr>
                {head?.children.map((cell, at) => (
                  <th key={at}>{draw(cell, at)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, at) => (
                <tr key={at}>
                  {row.children.map((cell, place) => (
                    <td key={place}>{draw(cell, place)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        );
      }
      case 'tableCell':
        return inner();
      case 'html':
        /* HTML in a document is shown as the text it is, and never run: a comment is left out */
        return node.value.startsWith('<!--') ? null : <code key={key}>{node.value}</code>;
      case 'yaml':
        return (
          <pre key={key} class="mdv-front">
            <code>{node.value}</code>
          </pre>
        );
      default:
        return inner();
    }
  };
  return <div class="mdv">{draw(props.tree, 0)}</div>;
}
