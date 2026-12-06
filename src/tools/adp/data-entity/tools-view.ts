/* Designer: one entity type of an ontology model, with its attributes and relations. What it holds is part of its
   model's document, so an edit here writes that document. */
import { h } from 'preact';
import { Entity } from './tools-view.tsx';
import { host } from '../../../common/tool/host';
import { $$, draw, type Item, type OntologyDocument, type Tool } from '../../../common/tool/kit';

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
  const definedIn = entity.definedIn ? host.items.modelNamed(entity.definedIn) : undefined;
  const types = host.stores.storage.catalogue.options('attribute-types');
  /* adds an attribute of a data type and puts the caret in its name, to give it one */
  const add = (type: string): Promise<void> =>
    change(entity, held => {
      held.attrs.push('newAttribute: ' + type);
      held.req.push(false);
    }).then(() => {
      host.window.repaint('editor');
      const added = $$<HTMLInputElement>('input[data-f="n"]', area).pop();
      added?.focus();
      added?.select();
    });
  host.toolbox.offers(
    entity,
    'the designer',
    [
      {
        title: 'Attributes',
        entries: types.map(type => ({ id: type, label: type, colour: 'yellow', square: true })),
      },
    ],
    entry => add(entry),
    host.toolbox.lockedBy(entity) || (entity.definedIn ? `A reference to ${entity.definedIn}` : ''),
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
          }).then(() => host.window.repaint('editor'));
        },
        add: () => void add('text'),
        open: host.open.openNow,
      },
    }),
  );
};

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['form'] as const;
