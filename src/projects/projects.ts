/* The project overview: search, the two lists, and opening a project. */
import { h } from 'preact';
import { $, $$, draw, hit } from '../common/dom';
import { go, pageReady } from '../common/nav';
import { startStored } from '../common/away';
import { startPage } from '../common/page';
import { reason } from '../common/reason';
import { toast } from '../common/popups';
import { connect, visit } from '../storage';
import { ProjectRows, SignedIn } from './projects.tsx';
import { openWizard } from './wizard';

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
    draw($('#pj-list'), h(ProjectRows, { rows, any: projects.list.length > 0, open }));
  }

  search.oninput = renderProjects;
  /* a new project starts with the wizard; what it asks comes from the storage, so the button waits for it, as it waited
     for the page */
  const add = $<HTMLButtonElement>('#pj-new');
  add.disabled = false;
  add.onclick = () => {
    add.disabled = true;
    openWizard(storage)
      .catch((error: unknown) => toast(reason(error)))
      .finally(() => {
        add.disabled = false;
      });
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
