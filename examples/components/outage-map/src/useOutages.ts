// Reads the outages and the regions from the source, and reads them again every few seconds.
import { useEffect, useState } from 'react';
import type { Outage, Region } from './types';

interface Read {
  outages: Outage[];
  regions: Region[];
  failed: boolean;
}

const NOTHING: Read = { outages: [], regions: [], failed: false };

export function useOutages(source: string | undefined, region: string | undefined, refreshSeconds: number): Read {
  const [read, setRead] = useState<Read>(NOTHING);

  useEffect(() => {
    if (!source) { setRead(NOTHING); return; }
    const stop = new AbortController();
    const url = region ? source + '?region=' + encodeURIComponent(region) : source;

    const load = async () => {
      try {
        const answer = await fetch(url, { signal: stop.signal, headers: { accept: 'application/json' } });
        if (!answer.ok) throw new Error('The source answered ' + answer.status);
        const { outages, regions } = await answer.json() as { outages: Outage[]; regions: Region[] };
        setRead({ outages, regions, failed: false });
      } catch (error) {
        // what was read last stays on the map
        if (!stop.signal.aborted) setRead(last => ({ ...last, failed: true }));
      }
    };

    void load();
    const timer = setInterval(load, refreshSeconds * 1000);
    return () => { stop.abort(); clearInterval(timer); };
  }, [source, region, refreshSeconds]);

  return read;
}
