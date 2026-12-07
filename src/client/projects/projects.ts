/* The project overview: search, the two lists, and opening a project. */
import { h, type ComponentChild } from 'preact';
import { $, $$, draw, drop, hit, raise, redraw } from '../common/dom';
import { go, pageReady } from '../common/nav';
import { startStored } from '../common/away';
import { startPage } from '../common/page';
import { reason } from '../common/reason';
import { dialog, menu, menuAt, toast } from '../common/popups';
import { connect, visit, type WorkspaceInfo } from '../../storage';
import { cloneFolderName, folderIn } from '../../storage/rules';
import { CloneRepository, OpenFolder, ProjectRows, SignedIn, WorkspaceGoes, WorkspaceName } from './projects.tsx';

async function start(): Promise<void> {
  startPage();
  const storage = await connect();
  const { catalogue, identity, projects } = storage;
  await Promise.all([catalogue.load(), identity.load(), projects.load()]);

  /* the list that shows: every project, or the assets among them */
  let list: 'all' | 'reuse' = 'all';
  const search = $<HTMLInputElement>('#pj-q');
  $('#pj-ver').textContent = catalogue.product;
  draw($('#pj-me'), h(SignedIn, { user: identity.user, signsOut: !storage.visitor }));
  if (storage.visitor) $('#pj-me').removeAttribute('data-go');
  else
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
    draw(
      $('#pj-list'),
      h(ProjectRows, {
        rows,
        any: projects.list.length > 0,
        workspaces: projects.workspaces,
        whole: list === 'all' && !query,
        open,
        asked,
        menu: workspaceMenu,
      }),
    );
  }
  /* What is done to a workspace, from the button of its header. Each is asked of the storage, and what it refuses is
     said. */
  const said = (error: unknown): void => toast(reason(error));
  const named = (title: string, ok: string, name: string, done: (name: string) => Promise<void>): void =>
    dialog(title, h(WorkspaceName, { name }), ok, form => {
      done($<HTMLInputElement>('#ws-name', form).value).then(renderProjects, said);
    });
  function workspaceMenu(workspace: WorkspaceInfo, button: HTMLElement): void {
    menuAt(button, [
      {
        label: 'New Workspace…',
        action: () => named('New Workspace', 'Create', '', name => projects.createWorkspace(name)),
      },
      {
        label: 'Rename…',
        action: () =>
          named('Rename Workspace', 'Rename', workspace.name, name => projects.renameWorkspace(workspace.id, name)),
      },
      {
        label: 'Delete…',
        disabled: projects.workspaces.length === 1 && `${workspace.name} is your only workspace, and stays.`,
        action: () =>
          dialog('Delete Workspace', h(WorkspaceGoes, { workspace }), 'Delete', () => {
            projects.deleteWorkspace(workspace.id, workspace.repositories > 0).then(renderProjects, said);
          }),
      },
    ]);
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
      /* the workspace it is cloned into where no directory is typed: the person's first until another is chosen */
      let into = projects.workspaces[0]?.id ?? '';
      const view = (): ComponentChild =>
        h(CloneRepository, {
          folder: folderIn(
            projects.workspaces.find(workspace => workspace.id === into)?.folder ?? '~/git',
            address.trim() ? cloneFolderName(address) : '…',
          ),
          workspaces: projects.workspaces,
          chosen: into,
          choose: id => {
            into = id;
            again();
          },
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
            projects.clone(address.trim(), value('#cl-folder'), value('#cl-ref'), value('#cl-root'), into).then(
              project => {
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
