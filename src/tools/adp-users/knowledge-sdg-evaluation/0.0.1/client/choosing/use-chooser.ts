/* Choosing the document an evaluation is about: one the project has, or one from this computer. */
import { useCallback, useEffect, useState } from 'preact/hooks';
import type { Item, ToolHost } from '../../../../../../core/client/portal/tool/kit';
import { ignored } from '../../../../../../core/log';
import { ENDINGS, isReadable } from '../../disk/values';

/* the largest document that is added from the computer, as the storage takes it */
const MOST_BYTES = 100 * 1024 * 1024;

export interface Choosing {
  readonly files: readonly string[] | undefined;
  readonly busy: boolean;
  readonly over: boolean;
  readonly add: (file: File | undefined) => Promise<void>;
  readonly dragged: (event: DragEvent) => void;
  readonly away: () => void;
  readonly dropped: (event: DragEvent) => void;
}

/** The documents of the project that can be evaluated, and adding one from the computer. */
export function useChooser(host: ToolHost, item: Item, set: (path: string) => void): Choosing {
  const [files, setFiles] = useState<readonly string[] | undefined>();
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  useEffect(() => {
    const now = { left: false };
    Promise.all(ENDINGS.map(ending => host.hierarchy.filesEnding(item, ending).catch(() => [])))
      .then(found => {
        if (!now.left) {
          setFiles([...new Set(found.flat())].sort((a, b) => a.localeCompare(b)));
        }
      })
      .catch(ignored('sdg/documents'));
    return () => {
      now.left = true;
    };
  }, [item.id]);
  const add = useCallback(
    async (file: File | undefined): Promise<void> => {
      if (!file) {
        return;
      }
      if (!isReadable(file.name)) {
        host.problems.failed(item, `${file.name} is no Markdown, HTML or PDF file.`);
        return;
      }
      if (file.size > MOST_BYTES) {
        host.problems.failed(item, `${file.name} is larger than 100 MB, and is not added.`);
        return;
      }
      setBusy(true);
      try {
        const path = await host.hierarchy.addFile(item, file.name, new Uint8Array(await file.arrayBuffer()));
        if (path) {
          set(path);
        }
      } finally {
        setBusy(false);
      }
    },
    [item.id, set],
  );
  return {
    files,
    busy,
    over,
    add,
    dragged: event => {
      if (event.dataTransfer?.types.includes('Files')) {
        event.preventDefault();
        setOver(true);
      }
    },
    away: () => {
      setOver(false);
    },
    dropped: event => {
      event.preventDefault();
      setOver(false);
      void add(event.dataTransfer?.files[0]);
    },
  };
}
