/* What the page asks the service: the base map, which is a folder of GeoJSON files beside the map. A file of the
   project is read whole up to some megabytes, so a base map comes in parts, and the page asks them one by one. */
import type { ToolCall, ToolCalls } from '../../../../../../core/platform/service/tool-call';
import { form } from '../../disk/disk';
import type { ToolDocument } from '../../document';
import { baseAddress, type Found, layFor } from '../../model/based';

const base: ToolCall<{ part?: string }, { parts: string[]; text: string }> = {
  title: 'Read the base map',
  arguments: {
    type: 'object',
    properties: {
      part: { type: 'string', description: 'The name of one part; without it only the names of the parts come back.' },
    },
  },
  looked: true,
  run: async (asked, host) => {
    if (!host.document || !host.text || !host.names || !host.address) {
      throw new Error('The base map is read where the file of the map can be read.');
    }
    const doc = form.text.read(await host.document()) as ToolDocument;
    if (!doc.base) {
      return { parts: [], text: '' };
    }
    const folder = baseAddress(host.address, doc.base);
    const parts = (await host.names(folder)).filter(name => name.endsWith('.geojson')).sort();
    if (asked.part === undefined) {
      return { parts, text: '' };
    }
    if (!parts.includes(asked.part)) {
      throw new Error(`The base map has no part "${asked.part}".`);
    }
    return { parts, text: (await host.text(`${folder}/${asked.part}`)) ?? '' };
  },
};
const bases: ToolCall<Record<string, never>, { found: Found[] }> = {
  title: 'Find the base maps beside the map',
  arguments: { type: 'object', properties: {} },
  looked: true,
  run: async (_asked, host) => {
    if (!host.text || !host.names || !host.address) {
      throw new Error('Base maps are found where the folder of the map can be read.');
    }
    const beside = host.address.split('/').slice(0, -1).join('/');
    const found: Found[] = [];
    for (const folder of (await host.names(beside)).filter(name => !name.includes('.')).sort()) {
      const at = baseAddress(host.address, folder);
      const parts = (await host.names(at)).filter(name => name.endsWith('.geojson'));
      const texts: string[] = [];
      for (const part of parts) {
        texts.push((await host.text(`${at}/${part}`)) ?? '');
      }
      const lay = layFor(folder, texts);
      if (lay) {
        found.push(lay);
      }
    }
    return { found };
  },
};
export const calls: ToolCalls = { base, bases };
