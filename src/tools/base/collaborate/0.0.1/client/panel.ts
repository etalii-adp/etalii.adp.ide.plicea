/* The Collaborate panel (spec 102, FR-002 to FR-004): "Collaborate" on a drawing that is not shared asks the host's
   name and the first link's time and access, and starts; on one that is shared it shows the collaboration that runs,
   with its links and its participants, and stops it. */
import { h } from 'preact';
import { DEFAULT_LINK_MINUTES, LINK_TIMES } from '../../../../ide/ide-collaboration/0.0.1/client/public';
import { nameOk } from '../../../../ide/ide-collaboration/0.0.1/client/public';
import { $, type Item } from '../../../../../core/client/common/tool/kit';
import { copy, dialog, failed, toast, userName } from './reach';
import { hostings } from './hosted';
import { Running, StartForm } from './panel.tsx';

const WHY_NOT_STARTED = 'The collaboration could not start: ';

/* the panel of a document's collaboration, as it is now */
export function collaboratePanel(item: Item): void {
  const hosting = hostings().of(item);
  if (hosting) {
    runningPanel(item);
    return;
  }
  const name = userName();
  dialog(
    `Collaborate on ${item.name}`,
    h(StartForm, { name: name.slice(0, 20), times: LINK_TIMES, minutes: DEFAULT_LINK_MINUTES }),
    'Start',
    form => {
      const typed = $<HTMLInputElement>('#co-n', form).value.trim();
      if (!nameOk(typed)) {
        toast('A name is one to twenty characters.');
        return;
      }
      const minutes = Number($<HTMLSelectElement>('#co-t', form).value);
      const access = $<HTMLSelectElement>('#co-a', form).value === 'look' ? 'look' : 'edit';
      hostings()
        .start(item, { name: typed, access, minutes })
        .then(
          () => {
            runningPanel(item);
          },
          (error: unknown) => {
            failed(WHY_NOT_STARTED + (error instanceof Error ? error.message : String(error)));
          },
        );
    },
  );
}

/* the collaboration that runs: its links, its participants, and a way to stop it */
function runningPanel(item: Item): void {
  const hosting = hostings().of(item);
  if (!hosting) {
    return;
  }
  const { collaboration } = hosting;
  dialog(
    `Collaborating on ${item.name}`,
    h(Running, {
      watch: changed => collaboration.watch(changed),
      links: () => collaboration.links.map(link => ({ link, address: hosting.address(link) })),
      participants: () => collaboration.roster(),
      times: LINK_TIMES,
      minutes: DEFAULT_LINK_MINUTES,
      controls: {
        copy,
        setAccess: (id, access) => {
          collaboration.setAccess(id, access);
        },
        disconnect: id => {
          collaboration.disconnect(id);
        },
        endLink: code => {
          collaboration.endLink(code);
        },
        addLink: (access, minutes) => void collaboration.addLink(access, minutes),
      },
    }),
    'Copy link',
    () => {
      const [first] = collaboration.links.filter(link => !link.ended);
      if (first) {
        copy(hosting.address(first));
      }
    },
    'Close',
    { label: 'Stop collaborating', action: () => void hostings().stop(item) },
    { wide: true },
  );
}
