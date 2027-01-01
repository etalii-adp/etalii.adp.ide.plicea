/* The project overview: search, the two lists, and opening a project. */
import '../given/symbols';
import { ignored } from '../../log';
import { h, type ComponentChild } from 'preact';
import { $, $$, draw, drop, hit, raise, redraw } from '../portal/dom';
import { go, pageReady } from '../portal/nav';
import { startStored } from '../portal/dialogs/away';
import { startPage } from '../portal/page';
import { reason } from '../portal/dialogs/reason';
import { dialog, menu, menuAt, toast } from '../portal/dialogs/popups';
import { visit, type WorkspaceInfo } from '../../storage';
import { connect, servedInPage } from '../portal/connect';
import { cloneFolderName, folderIn } from '../../storage/rules/names-and-paths';
import { CloneRepository, OpenFolder, ProjectRows, SignedIn, WorkspaceGoes, WorkspaceName } from './projects.tsx';

/* the id of the online version's workspace of the published examples (etalii.adp spec 105, amendment 2) */
const EXAMPLES = 'examples';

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
  /* the sign-in page shows once the storage ended the sign-in and the page dropped its token: going there sooner
     carries the old token along, and the sign-in page would lead on as signed in */
  $('#pj-me').onclick = () => {
    void identity
      .signOut()
      .catch(ignored('client/projects/projects'))
      .finally(() => {
        go('login');
      });
  };

  /* What was asked and refused is said above the list, where it stays until something is done: this page has no Problems. */
  const refusal = $('#pj-no');
  const said = (error?: unknown): void => {
    refusal.textContent = error === undefined ? '' : reason(error);
    refusal.hidden = error === undefined;
    /* it stands above a list that may be scrolled far down, where the row that was chosen is */
    if (error !== undefined) {
      refusal.scrollIntoView({ block: 'nearest' });
    }
  };
  /* what was asked is done: the list shows it */
  const done = (): void => {
    said();
    renderProjects();
  };

  /* the IDE page opens the project the visit remembers */
  const open = (id: string): void => {
    projects.open(id).then(() => {
      visit.set('project', id);
      go('ide');
    }, said);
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
  const named = (title: string, ok: string, name: string, run: (name: string) => Promise<void>): void => {
    dialog(title, h(WorkspaceName, { name }), ok, form => {
      run($<HTMLInputElement>('#ws-name', form).value).then(done, said);
    });
  };
  /* the online version's Examples are the published examples: never renamed or deleted (etalii.adp spec 105, FR-041) */
  const fixed = (workspace: WorkspaceInfo): string | false =>
    workspace.id === EXAMPLES && `${workspace.name} holds the published examples. Start Over takes them afresh.`;
  /* In the online version a deleted workspace is gone for good: what is lost is named, and the name is typed before Delete
     can be pressed (FR-044); elsewhere the dialog asks as it did. */
  const deleting = async (workspace: WorkspaceInfo): Promise<void> => {
    if (!servedInPage()) {
      dialog('Delete Workspace', h(WorkspaceGoes, { workspace }), 'Delete', () => {
        projects.deleteWorkspace(workspace.id, workspace.repositories > 0).then(renderProjects, said);
      });
      return;
    }
    const losses = await projects.workspaceLoss(workspace.id);
    let typed = '';
    dialog(
      'Delete Workspace',
      h(WorkspaceGoes, { workspace, losses }),
      'Delete for Good',
      () => {
        projects.deleteWorkspace(workspace.id, true, typed).then(done, said);
      },
      'Cancel',
      undefined,
      { wide: true },
    );
    const box = $<HTMLInputElement>('#ws-confirm');
    const ok = box.closest('form')?.querySelector<HTMLButtonElement>('.btn.pri');
    if (ok) {
      ok.disabled = true;
    }
    box.addEventListener('input', () => {
      typed = box.value;
      if (ok) {
        ok.disabled = typed !== workspace.name;
      }
    });
  };
  function workspaceMenu(workspace: WorkspaceInfo, button: HTMLElement): void {
    menuAt(button, [
      {
        label: 'New Workspace',
        action: () => {
          named('New Workspace', 'Create', '', name => projects.createWorkspace(name));
        },
      },
      {
        label: 'Rename',
        disabled: fixed(workspace),
        action: () => {
          named('Rename Workspace', 'Rename', workspace.name, name => projects.renameWorkspace(workspace.id, name));
        },
      },
      {
        label: 'Delete',
        disabled:
          fixed(workspace) || (projects.makesIn.length === 1 && `${workspace.name} is your only workspace, and stays.`),
        action: () => void deleting(workspace).catch(said),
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
                projects.forget(project.id).then(done, said);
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
    opens.onclick = () => {
      dialog('Open Folder', h(OpenFolder, null), 'Open', form => {
        const value = (id: string): string => $<HTMLInputElement>(id, form).value.trim();
        projects.add(value('#of-folder'), value('#of-root')).then(done, said);
      });
    };
    /* "Clone Repository" asks what names the project and has the storage clone it. The dialog stays while git clones,
       and says why where that is refused; the project that is cloned opens. Closed meanwhile, the clone goes on, and a
       message says how it ended. */
    const clones = $<HTMLButtonElement>('[data-nyi="Clone Repository"]');
    delete clones.dataset.nyi;
    clones.onclick = () => {
      let [address, busy, refused] = ['', false, ''];
      /* the workspace it is cloned into where no directory is typed: the person's first until another is chosen */
      let into = projects.makesIn[0]?.id ?? '';
      const view = (): ComponentChild =>
        h(CloneRepository, {
          folder: folderIn(
            projects.makesIn.find(workspace => workspace.id === into)?.folder ?? '~/git',
            address.trim() ? cloneFolderName(address) : '…',
          ),
          workspaces: projects.makesIn,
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
                } else {
                  toast(`${project.name} is cloned.`, 'Open', () => {
                    open(project.id);
                  });
                }
              },
              (error: unknown) => {
                if (!asked.isConnected) {
                  said(error);
                  return;
                }
                [busy, refused] = [false, reason(error)];
                again();
              },
            );
          },
          cancel: () => {
            drop(asked);
          },
        });
      const asked: HTMLElement = raise(view());
      const again = (): void => {
        if (asked.isConnected) {
          redraw(asked, view());
        }
      };
      $<HTMLInputElement>('#cl-url', asked).focus();
    };
  }

  search.oninput = renderProjects;
  /* a new project starts with the wizard, which is a page of its own */
  const add = $<HTMLButtonElement>('#pj-new');
  add.disabled = false;
  add.onclick = () => {
    go('wizard');
  };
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
