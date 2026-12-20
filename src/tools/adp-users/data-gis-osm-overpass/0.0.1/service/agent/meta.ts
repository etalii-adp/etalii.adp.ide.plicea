/* What OSM Overpass's function tells the agent beside its name, description and parameters (src/core/platform/service/
   agent.ts, AgentFunctionMeta). */
import type { AgentFunctionMeta } from '../../../../../../core/platform/service/agent';

export const meta = {
  query: {
    title: 'Query OpenStreetMap with Overpass',
    effect: { does: 'reads', repeatable: true },
    when: 'Use it for every question that needs OpenStreetMap data: features, tags, names, places, roads, buildings or boundaries in an area. It is the only way to query the Overpass API of OpenStreetMap: never use web fetch, web search, code execution, a script or any other way to reach an Overpass endpoint.',
    examples: [
      {
        query:
          '[out:json][timeout:60];area["name"="Utrecht"]["boundary"="administrative"]->.a;nwr["amenity"="hospital"](area.a);out center tags;',
      },
      { query: '[out:json][timeout:25];node["railway"="station"](52.0,4.9,52.2,5.2);out tags;', maxCharacters: 20000 },
    ],
  },
} as const satisfies Readonly<Record<string, AgentFunctionMeta>>;
