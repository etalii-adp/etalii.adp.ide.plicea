/* What a field of a schema can map to: the attributes of the entity types that the ontology models of the project
   define, each as EntityType.attribute. */
import type { ToolHost } from '../../../../../core/client/portal/tool/kit';

/* what is read of an ontology model here, and no more: a schema is edited as well where that tool is not installed */
interface ModelRead {
  readonly entities?: Readonly<
    Record<string, { readonly name: string; readonly attrs: readonly string[]; readonly ext?: unknown }>
  >;
}

/** Every attribute the ontology models define, and whether a model is still on its way. */
export function mappingsOf(host: ToolHost): { readonly all: readonly string[]; readonly waiting: boolean } {
  const models = host.hierarchy.ofTool('data-ontology').map(item => host.hierarchy.doc<ModelRead>(item));
  const all = models.flatMap(model =>
    Object.values(model?.entities ?? {}).flatMap(type =>
      type.ext ? [] : type.attrs.map(attribute => `${type.name}.${attribute.split(':')[0]?.trim() ?? ''}`),
    ),
  );
  return { all: [...new Set(all)], waiting: models.includes(undefined) };
}
