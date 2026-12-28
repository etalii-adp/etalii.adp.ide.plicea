import type { Relation } from '../../../../../core/client/common/tool/kit';
import { type VNode, h } from 'preact';
import { $$, draw, type Item, type Tool, type ToolHost } from '../../../../../core/client/common/tool/kit';
import type { OntologyDocument } from '../../../data-ontology/0.0.1/public';
import { nth, present } from '../../../../../core/platform/present';

/* an attribute is kept as "name: type" */
const splitAttr = (attribute: string): [name: string, type: string] => {
  const i = attribute.indexOf(': ');
  return i < 0 ? [attribute, 'text'] : [attribute.slice(0, i), attribute.slice(i + 2)];
};

interface Held {
  attrs: string[];
  req: boolean[];
}

/* changes what an entity type holds, in its model's document */
const change = (host: ToolHost, item: Item, by: (held: Held) => void): Promise<unknown> =>
  host.shell.edit<OntologyDocument>(
    item,
    { entities: {}, relations: [] },
    doc => {
      const content = (doc.entities[item.id] ??= { attrs: [] });
      const held: Held = { attrs: content.attrs, req: content.req ?? content.attrs.map((_, i) => i < 2) };
      by(held);
      content.attrs = held.attrs;
      content.req = held.req;
    },
    present(item.parent, 'item.parent'),
  );

/* An edit of a field writes the document and leaves the designer as it is, with what is being typed; taking an
   attribute away or adding one draws it again. */
/* the tool, drawn with the components of its template (view.tsx), which hands them in */
export const viewWith =
  ({
    Entity,
  }: {
    Entity: (props: {
      item: Item;
      attributes: readonly Attribute[];
      types: readonly string[];
      locked: boolean;
      original: Item | undefined;
      relations: readonly Relation[];
      on: EntityActions;
    }) => VNode;
  }): Tool =>
  (area, entity, host) => {
    const model = present(entity.parent, 'entity.parent');
    const siblings = model.children ?? [];
    const attributes = entity.attributes ?? [];
    const required = entity.required ?? attributes.map((_, i) => i < 2);
    /* the ontology it is defined in, by its name: an ontology is the tool this one is made of (needs, tool.ts) */
    const definedIn = entity.definedIn
      ? host.hierarchy.ofTool('onto').find(item => item.name === entity.definedIn)
      : undefined;
    const types = host.hierarchy.options('attribute-types');
    /* adds an attribute of a data type and puts the caret in its name, to give it one */
    const add = (type: string): Promise<void> =>
      change(host, entity, held => {
        held.attrs.push('newAttribute: ' + type);
        held.req.push(false);
      }).then(() => {
        host.shell.redraw();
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
        locked: !!host.hierarchy.readOnlyBy(entity) || !!entity.definedIn,
        original: definedIn && (definedIn.children ?? []).find(child => child.name === entity.name && !child.definedIn),
        relations: (model.relations ?? []).filter(
          rel => (rel[0] === entity || rel[1] === entity) && siblings.includes(rel[0]) && siblings.includes(rel[1]),
        ),
        on: {
          name: (at, name) => {
            void change(host, entity, held => {
              const [was, type] = splitAttr(nth(held.attrs, at));
              held.attrs[at] = (name.trim() || was) + ': ' + type;
            });
          },
          type: (at, type) => {
            void change(host, entity, held => {
              held.attrs[at] = splitAttr(nth(held.attrs, at))[0] + ': ' + type;
            });
          },
          required: (at, on) => {
            void change(host, entity, held => {
              held.req[at] = on;
            });
          },
          remove: at => {
            void change(host, entity, held => {
              held.attrs.splice(at, 1);
              held.req.splice(at, 1);
            }).then(() => {
              host.shell.redraw();
            });
          },
          add: () => void add('text'),
          open: host.shell.openNow,
        },
      }),
    );
  };

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['form'] as const;

/* an attribute as the designer shows it */
export interface Attribute {
  name: string;
  type: string;
  required: boolean;
}

/* what the designer asks for: an attribute is named by its place */
export interface EntityActions {
  name: (at: number, name: string) => void;
  type: (at: number, type: string) => void;
  required: (at: number, on: boolean) => void;
  remove: (at: number) => void;
  add: () => void;
  open: (item: Item) => void;
}
