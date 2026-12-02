/* The project overview: search, the two lists, and opening a project. */
import { h, type ComponentChild } from 'preact';
import { $, $$, draw, drop, hit, raise, redraw } from '../common/dom';
import { go, pageReady } from '../common/nav';
import { startStored } from '../common/away';
import { startPage } from '../common/page';
import { reason } from '../common/reason';
import { dialog, menu, toast } from '../common/popups';
import { connect, visit } from '../storage';
import { cloneFolderName } from '../storage/rules';
import { CloneRepository, OpenFolder, ProjectRows, SignedIn } from './projects.tsx';

async function start(): Promise<void> {
  startPage();
  const storage = await connect();
  const { catalogue, identity, projects } = storage;
  await Promise.all([catalogue.load(), identity.load(), projects.load()]);

  /* the list that shows: every project, or the assets among them */
  let list: 'all' | 'reuse' = 'all';
  const search = $<HTMLInputElement>('#pj-q');
  $('#pj-ver').textContent = catalogue.product;
  draw($('#pj-me'), h(SignedIn, { user: identity.user }));
  $('#pj-me').onclick = () => {
    void identity.signOut().catch(() => undefined);
  };

  /* the IDE page opens the project the visit remembers */
  const open = (id: string): void => {
    projects.open(id).then(
      () => {
        visit.set('project', id);
        go('ide');
      },
      (error: unknown) => toast(reason(error)),
    );
  };
  function renderProjects(): void {
    const query = search.value.trim().toLowerCase();
    const rows = projects.list.filter(
      project => (list === 'all' || project.asset) && (!query || project.name.toLowerCase().includes(query)),
    );
    $('#pj-n1').textContent = String(projects.list.length);
    $('#pj-n2').textContent = String(projects.list.filter(project => project.asset).length);
    $$('[data-pf]').forEach(button => button.classList.toggle('on', button.dataset.pf === list));
    draw($('#pj-list'), h(ProjectRows, { rows, any: projects.list.length > 0, open, asked }));
  }
  /* A storage that opens folders of the computer it runs on: "Open" asks for one, and a project can be taken off the
     list again, which touches none of its files. */
  const asked = projects.folders
    ? (project: { id: string; name: string }, event: MouseEvent): void => {
        event.preventDefault();
        menu(
          [
            {
              label: 'Remove from List',
              action: () => {
                projects.forget(project.id).then(renderProjects, (error: unknown) => toast(reason(error)));
              },
            },
          ],
          event.clientX,
          event.clientY,
        );
      }
    : undefined;
  if (projects.folders) {
    const opens = $<HTMLButtonElement>('[data-nyi=Open]');
    delete opens.dataset.nyi;
    opens.onclick = () =>
      dialog('Open Folder', h(OpenFolder, null), 'Open', form => {
        const value = (id: string): string => $<HTMLInputElement>(id, form).value.trim();
        projects
          .add(value('#of-folder'), value('#of-root'))
          .then(renderProjects, (error: unknown) => toast(reason(error)));
      });
    /* "Clone Repository" asks what names the project and has the storage clone it. The dialog stays while git clones,
       and says why where that is refused; the project that is cloned opens. Closed meanwhile, the clone goes on, and a
       message says how it ended. */
    const clones = $<HTMLButtonElement>('[data-nyi="Clone Repository"]');
    delete clones.dataset.nyi;
    clones.onclick = () => {
      let [address, busy, refused] = ['', false, ''];
      const view = (): ComponentChild =>
        h(CloneRepository, {
          folder: '~/git/' + (address.trim() ? cloneFolderName(address) : '…'),
          ready: !!address.trim(),
          busy,
          refused,
          typed: now => {
            address = now;
            again();
          },
          clone: () => {
            const value = (id: string): string => $<HTMLInputElement>(id, asked).value.trim();
            [busy, refused] = [true, ''];
            again();
            projects.clone(address.trim(), value('#cl-folder'), value('#cl-ref'), value('#cl-root')).then(
              project => {
                renderProjects();
                if (asked.isConnected) {
                  drop(asked);
                  open(project.id);
                } else toast(`${project.name} is cloned.`, 'Open', () => open(project.id));
              },
              (error: unknown) => {
                if (!asked.isConnected) return toast(reason(error));
                [busy, refused] = [false, reason(error)];
                again();
              },
            );
          },
          cancel: () => drop(asked),
        });
      const asked: HTMLElement = raise(view());
      const again = (): void => {
        if (asked.isConnected) redraw(asked, view());
      };
      $<HTMLInputElement>('#cl-url', asked).focus();
    };
  }

  search.oninput = renderProjects;
  /* a new project starts with the wizard, which is a page of its own */
  const add = $<HTMLButtonElement>('#pj-new');
  add.disabled = false;
  add.onclick = () => go('wizard');
  /* a project that was made in another window is listed here as well */
  projects.onChange(renderProjects);
  document.addEventListener('click', event => {
    const button = hit(event, '[data-pf]');
    if (button) {
      list = button.dataset.pf as typeof list;
      renderProjects();
    }
  });

  renderProjects();
  pageReady();
}

startStored(start);
