/* What each function of the GeoJSON data's agent statement tells the agent beside its name, description and
   parameters (src/tools/_service/agent.ts, AgentFunctionMeta): its title, what calling it does, when to use it, and
   examples. */
import type { AgentFunctionMeta } from '../../../../_service/agent';

export const meta: Readonly<Record<string, AgentFunctionMeta>> = {
  add_feature: {
    title: 'Add a GeoJSON feature',
    effect: { does: 'adds' },
    examples: [
      { kind: 'point', places: [5.12, 52.09], name: 'Utrecht Centraal' },
      { kind: 'area', places: [5.1, 52.08, 5.13, 52.08, 5.13, 52.1], name: 'Centre' },
    ],
  },
  import_features: {
    title: 'Import GeoJSON features',
    effect: { does: 'adds' },
    when: 'Use it rather than add_feature to add many features in one call, as from GeoJSON that was fetched or read before.',
    examples: [
      {
        geojson:
          '{"type":"FeatureCollection","features":[{"type":"Feature","geometry":{"type":"Point","coordinates":[5.12,52.09]},"properties":{"NAME":"Utrecht Centraal"}}]}',
        name_property: 'NAME',
      },
    ],
  },
  reshape_feature: { title: 'Reshape a GeoJSON feature', effect: { does: 'changes' } },
  set_property: {
    title: 'Set a property of GeoJSON features',
    effect: { does: 'changes' },
    examples: [{ features: ['f1', 'f2'], property: 'homes', value: '120', as: 'number' }],
  },
  remove_features: { title: 'Remove GeoJSON features', effect: { does: 'removes' } },
};
