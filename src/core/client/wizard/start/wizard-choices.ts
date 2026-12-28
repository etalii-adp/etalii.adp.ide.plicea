/* Choosing an example, options and recipes in the wizard, and making the project. */
import { refusalStep, requestOf, startEmpty, startWithExample, switchOption } from '../choices';
import { remembered } from '../restored';
import { Refused, visit } from '../../../storage';
import { go } from '../../portal/nav';
import { reason } from '../../portal/dialogs/reason';
import { $maybe } from '../../portal/dom';
import { keepArea } from '../wizard-answers';
import { still } from '../steps';
import type { ReadyWizardParts } from './wizard-told';
import type { WizardPicksParts } from './wizard-picks';

/** What the rest of it takes of this. */
export interface WizardChoicesParts {
  readonly pressSize: (id: string, key: string) => boolean;
  readonly pickExample: (id: string, again: boolean) => void;
  readonly pressExample: (id: string, key: string) => boolean;
  readonly pickEmpty: (again: boolean) => void;
  readonly seek: (text: string) => void;
  readonly toggleOption: (id: string) => void;
  readonly openQuestion: (id: string) => void;
  readonly says: (text: string) => void;
  readonly toggleRecipe: (id: string) => void;
  readonly keepAll: (all: boolean) => void;
  readonly openArea: (name: string) => void;
  readonly toggleArea: (name: string) => void;
  readonly points: (by: 'pointer' | 'focus', recipe: string) => void;
  readonly createProject: () => Promise<void>;
}

/** Choosing an example, options and recipes in the wizard, and making the project. */
export function makeWizardChoices(
  {
    catalogue,
    answers,
    free,
    wizard,
    page,
    askExisting,
    projects,
    remote,
    keeps,
    keptNow,
    keptIn,
    setup,
    LAST,
    NAMING,
    stage,
    openQuestions,
    openAreas,
    offered,
    beside,
  }: ReadyWizardParts,
  { idle, show, choose }: WizardPicksParts,
): WizardChoicesParts {
  /* an example in place of a kind of solution: the project is a copy of it, under a name of its own */
  function copy(id: string): void {
    const chosen = catalogue.examples.find(example => example.id === id);
    if (!chosen || id === answers.exampleId) {
      return;
    }
    startWithExample(answers, chosen, free);
    wizard.refused = '';
    wizard.reached = 0;
  }
  async function createProject(): Promise<void> {
    wizard.busy = true;
    wizard.refused = '';
    page.render(false);
    try {
      /* what the location holds already decides whether a remote is set: the answer is waited for */
      clearTimeout(wizard.pause);
      askExisting();
      await wizard.asking;
      const project = await projects.create(requestOf(answers, catalogue.recipes, remote()));
      /* what was left is made, and the next project starts from where this one went */
      wizard.made = true;
      delete wizard.entry.left;
      wizard.entry.last = remembered(wizard.entry.last, answers, catalogue.recipes, keeps() ? undefined : keptNow());
      keptIn.write(wizard.entry);
      /* the IDE page opens the project the visit remembers */
      visit.set('project', project.id);
      go('ide');
    } catch (error) {
      wizard.busy = false;
      /* the storage says why not: under the address where it is the address, and under the name otherwise */
      try {
        const why = reason(error);
        const about = refusalStep(error instanceof Refused ? error.code : '', why, setup.host !== 'none');
        if (about === 'repository') {
          setup.refused = why;
          wizard.step = LAST;
        } else {
          wizard.refused = why;
          /* a name is asked on the first step too: a person who made the project there stays there */
          wizard.step = about === 'name' && wizard.step === 0 ? 0 : NAMING;
        }
        page.render();
        if (about === 'location') {
          $maybe<HTMLInputElement>('#wz-path', stage)?.focus();
        }
      } catch (unknown) {
        page.render();
        throw unknown;
      }
    }
  }
  /* a second click on an example goes on with it, and so does Enter */
  const pickExample = idle((id: string, again: boolean) => {
    copy(id);
    if (again) {
      wizard.step = NAMING;
      page.render();
    } else {
      show(`[data-example="${id}"]`);
    }
  });
  /* a project with nothing in it: a second click goes on with it, to its name and where it is kept */
  const pickEmpty = idle((again: boolean) => {
    if (!answers.empty) {
      startEmpty(answers);
      wizard.refused = '';
      wizard.reached = 0;
    }
    if (again) {
      wizard.step = NAMING;
      page.render();
    } else {
      show('[data-empty]');
    }
  });
  function pressExample(id: string, key: string): boolean {
    if (wizard.busy || key !== 'Enter') {
      return false;
    }
    copy(id);
    wizard.step = NAMING;
    page.render();
    return true;
  }
  const toggleOption = idle((id: string) => {
    switchOption(answers, id);
    show(`[data-opt="${id}"]`);
  });
  const flip = (set: Set<string>, id: string): void => {
    if (!set.delete(id)) {
      set.add(id);
    }
  };
  const openQuestion = idle((id: string) => {
    flip(openQuestions, id);
    show(`[data-more="${id}"]`);
  });
  const openArea = idle((name: string) => {
    flip(openAreas, name);
    show(`[data-fold="${name}"]`);
  });
  const toggleArea = idle((name: string) => {
    keepArea(answers, offered(), name);
    show(`[data-keep="${name}"]`);
  });
  /* what is typed to find a choice or a recipe: the field keeps the focus */
  const seek = idle((text: string) => {
    wizard.sought = text;
    page.render(false);
    if (!text) {
      $maybe('#wz-seek', stage)?.focus();
    }
  });
  /* what a small switch is, said under the questions while it is pointed at or has the focus */
  function says(text: string): void {
    const line = $maybe('.wz-said', stage);
    if (line) {
      line.textContent = text;
    }
  }
  /* The recipe that is pointed at or has the focus marks what it adds in the hierarchy, and the hierarchy shows the
     first of it; it does not glide there for who asked for less motion. */
  const at = { pointer: '', focus: '' };
  function points(by: 'pointer' | 'focus', recipe: string): void {
    at[by] = recipe;
    /* the one with the focus where there is one: leaving it gives the hierarchy back to the one that is pointed at */
    const id = at.focus || at.pointer;
    const tree = $maybe('.wz-tree', stage);
    if (!tree) {
      return;
    }
    let first: HTMLElement | undefined;
    for (const row of tree.querySelectorAll<HTMLElement>('.wz-row')) {
      const mine = !!id && (row.dataset.from ?? '').split(' ').includes(id);
      row.classList.toggle('mark', mine);
      if (mine) {
        first ??= row;
      }
    }
    if (!first) {
      return;
    }
    const top = first.offsetTop - tree.offsetTop;
    if (top < tree.scrollTop || top + first.offsetHeight > tree.scrollTop + tree.clientHeight) {
      tree.scrollTo({ top: Math.max(0, top - first.offsetHeight * 2), behavior: still ? 'auto' : 'smooth' });
    }
  }
  const toggleRecipe = idle((id: string) => {
    if (!answers.aside.delete(id)) {
      answers.aside.add(id);
    }
    show(`[data-rec="${id}"]`);
  });
  const keepAll = idle((all: boolean) => {
    answers.aside.clear();
    if (!all) {
      for (const recipe of offered()) {
        answers.aside.add(recipe.id);
      }
    }
    show(`[data-all="${all ? '1' : ''}"]`);
  });
  /* the kinds of solution are one choice: the arrow keys go from one to the next, and Enter goes on with the one that
     has the focus */
  function pressSize(id: string, key: string): boolean {
    if (wizard.busy) {
      return false;
    }
    const ids = catalogue.sizes.map(size => size.id);
    const i = ids.indexOf(id);
    const to =
      key === 'ArrowRight' || key === 'ArrowDown'
        ? ids[i + 1]
        : key === 'ArrowLeft' || key === 'ArrowUp'
          ? ids[i - 1]
          : key === 'Enter'
            ? id
            : undefined;
    if (!to) {
      return false;
    }
    choose(to);
    if (key === 'Enter') {
      wizard.step = beside(0, 1);
      page.render();
    } else {
      show(`[data-size="${to}"]`);
    }
    return true;
  }
  return {
    pressSize,
    pickExample,
    pressExample,
    pickEmpty,
    seek,
    toggleOption,
    openQuestion,
    says,
    toggleRecipe,
    keepAll,
    openArea,
    toggleArea,
    points,
    createProject,
  };
}
