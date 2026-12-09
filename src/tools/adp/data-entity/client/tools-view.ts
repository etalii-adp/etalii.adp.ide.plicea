/* Designer: one entity type of an ontology model, with its attributes and relations. What it holds is part of its
   model's document, so an edit here writes that document. */
import { h } from 'preact';
import { Entity } from './tools-view.tsx';
import { capability, host } from '../../../../client/common/tool/host';
import { $$, draw, type Item, type Tool } from '../../../../client/common/tool/kit';
import type { OntologyDocument } from '../../data-ontology/tools-document';
/* what this tool needs of the page besides the core of the contract (src/client/common/tool/contract.ts) */
const needs = { toolbox: capability('toolbox') } as const;

/* an attribute is kept as "name: type" */
const splitAttr = (attribute: string): [name: string, type: string] => {
  const i = attribute.indexOf(': ');
  return i < 0 ? [attribute, 'text'] : [attribute.slice(0, i), attribute.slice(i + 2)];
};

type Held = { attrs: string[]; req: boolean[] };
/* changes what an entity type holds, in its model's document */
const change = (item: Item, by: (held: Held) => void): Promise<unknown> =>
  host.documents.edit<OntologyDocument>(
    item,
    { entities: {}, relations: [] },
    doc => {
      const content = (doc.entities[item.id] ??= { attrs: [] });
      const held: Held = { attrs: content.attrs, req: content.req ?? content.attrs.map((_, i) => i < 2) };
      by(held);
      content.attrs = held.attrs;
      content.req = held.req;
    },
    item.parent!,
  );

/* An edit of a field writes the document and leaves the designer as it is, with what is being typed; taking an
   attribute away or adding one draws it again. */
export const view: Tool = (area, entity) => {
  const model = entity.parent!;
  const siblings = model.children || [];
  const attributes = entity.attributes ?? [];
  const required = entity.required ?? attributes.map((_, i) => i < 2);
  /* the ontology it is defined in, by its name: an ontology is the tool this one is made of (needs, tools-kind.ts) */
  const definedIn = entity.definedIn
    ? host.items.ofTool('onto').find(item => item.name === entity.definedIn)
    : undefined;
  const types = host.stores.options('attribute-types');
  /* adds an attribute of a data type and puts the caret in its name, to give it one */
  const add = (type: string): Promise<void> =>
    change(entity, held => {
      held.attrs.push('newAttribute: ' + type);
      held.req.push(false);
    }).then(() => {
      host.window.redraw();
      const added = $$<HTMLInputElement>('input[data-f="n"]', area).pop();
      added?.focus();
      added?.select();
    });
  needs.toolbox.offers(
    entity,
    'the designer',
    [
      {
        title: 'Attributes',
        entries: types.map(type => ({ id: type, label: type, colour: 'yellow', square: true })),
      },
    ],
    entry => add(entry),
    needs.toolbox.lockedBy(entity) || (entity.definedIn ? `A reference to ${entity.definedIn}` : ''),
  );
  draw(
    area,
    h(Entity, {
      key: entity.id,
      item: entity,
      attributes: attributes.map((attr, i) => {
        const [name, type] = splitAttr(attr);
        return { name, type, required: !!required[i] };
      }),
      types,
      locked: !!host.items.readOnlyBy(entity) || !!entity.definedIn,
      original: definedIn && (definedIn.children || []).find(child => child.name === entity.name && !child.definedIn),
      relations: (model.relations || []).filter(
        rel => (rel[0] === entity || rel[1] === entity) && siblings.includes(rel[0]) && siblings.includes(rel[1]),
      ),
      on: {
        name: (at, name) => {
          void change(entity, held => {
            const [was, type] = splitAttr(held.attrs[at]);
            held.attrs[at] = (name.trim() || was) + ': ' + type;
          });
        },
        type: (at, type) => {
          void change(entity, held => {
            held.attrs[at] = splitAttr(held.attrs[at])[0] + ': ' + type;
          });
        },
        required: (at, on) => {
          void change(entity, held => {
            held.req[at] = on;
          });
        },
        remove: at => {
          void change(entity, held => {
            held.attrs.splice(at, 1);
            held.req.splice(at, 1);
          }).then(() => host.window.redraw());
        },
        add: () => void add('text'),
        open: host.open.openNow,
      },
    }),
  );
};

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['form'] as const;
