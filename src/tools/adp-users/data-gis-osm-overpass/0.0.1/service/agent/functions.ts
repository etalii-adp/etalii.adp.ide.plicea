/* What OSM Overpass offers the agent a person set (src/core/platform/service/functions.ts): overpass_query, which asks
   the Overpass API of OpenStreetMap, endpoint by endpoint in the order the settings list them, until one answers
   (query.ts). It works on no document of the project. */
import type { ToolFunction } from '../../../../../../core/platform/service/functions';
import { meta } from './meta';
import { ANSWER_CHARACTERS, askOverpass, MOST_ANSWER_CHARACTERS, MOST_WAIT_SECONDS, WAIT_SECONDS } from './query';

/* the longest query it takes */
const MOST_QUERY = 100_000;

export const functions: readonly ToolFunction[] = [
  {
    name: 'query',
    description: `Runs an Overpass QL (or Overpass XML) query on the Overpass API of OpenStreetMap and answers what it found. This is the only way an agent may query OpenStreetMap Overpass data: it tries the Overpass endpoints the person listed in their order, with their tokens, parameters and User-Agent, and moves on to the next where one cannot be reached, is busy or runs out of time, so it fails only where no endpoint works. Put [out:json] at the start of the query for JSON, and a [timeout:...] that fits; keep the area small and ask only for what is needed (out tags, out center, out ids, out count), as large answers are cut short.`,
    parameters: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'The Overpass QL (or Overpass XML) query, as it would be sent to an /api/interpreter endpoint.',
          minLength: 1,
          maxLength: MOST_QUERY,
        },
        waitSeconds: {
          type: 'integer',
          description: `How many seconds to wait for one endpoint before trying the next; ${WAIT_SECONDS} where left out.`,
          minimum: 5,
          maximum: MOST_WAIT_SECONDS,
        },
        maxCharacters: {
          type: 'integer',
          description: `How many characters of the answer to give at most; ${ANSWER_CHARACTERS} where left out.`,
          minimum: 1000,
          maximum: MOST_ANSWER_CHARACTERS,
        },
      },
      required: ['query'],
    },
    meta: meta.query,
    run: async (args, host) => {
      const answered = await askOverpass(
        {
          query: String(args.query),
          ...(typeof args.waitSeconds === 'number' ? { waitSeconds: args.waitSeconds } : {}),
          ...(typeof args.maxCharacters === 'number' ? { maxCharacters: args.maxCharacters } : {}),
        },
        host,
      );
      return { said: answered.said, step: `Queried OpenStreetMap through ${answered.by}` };
    },
  },
];
