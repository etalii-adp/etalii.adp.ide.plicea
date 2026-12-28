/* What the wizard shows at each of its steps. */
import { STEPS, type StepId, folderOf } from '../steps';
import { type ComponentChild, Fragment, h } from 'preact';
import { KeptRemotes, Repository } from '../../portal/tool/kit/repository.tsx';
import { $maybe, draw } from '../../portal/dom';
import { Described, Fields, Proposals, Sizes } from '../wizard.tsx';
import { Brought, Examples, Tools } from '../examples.tsx';
import { toolsOfFields, toolsSought } from '../wizard-fields';
import { NoRecipes, Questions, Recipes } from '../recipes.tsx';
import { areasOf, linesOf } from '../wizard-answers';
import { SOLUTION } from '../../../loader/system';
import { Naming } from '../naming.tsx';
import { answersOf } from '../../../storage/rules/names-and-paths';
import { nth } from '../../../platform/present';
import { Left, Named, Summary, Wizard } from '../wizard-steps.tsx';
import { type Stop, goesOn, started } from '../choices';
import type { ReadyWizardParts } from './wizard-told';
import type { WizardPicksParts } from './wizard-picks';
import type { WizardChoicesParts } from './wizard-choices';
import { SOFTWARE } from '../../../platform/kind/wizard';

/** What the rest of it takes of this. */
export interface WizardViewParts {
  readonly view: () => ComponentChild;
}

/** What the wizard shows at each of its steps. */
export function makeWizardView(
  {
    askExisting,
    wizard,
    keeps,
    setup,
    stage,
    catalogue,
    answers,
    fields,
    size,
    openQuestions,
    offered,
    openAreas,
    kept,
    hierarchy,
    example,
    projects,
    askSoon,
    page,
    nameRefused,
    summary,
    skipped,
    stops,
    place,
    repositorySays,
    acted,
    NAMING,
    LAST,
    beside,
  }: ReadyWizardParts,
  {
    idle,
    show,
    pickField,
    describe,
    help,
    asked,
    proposed,
    pickProposed,
    point,
    pickTool,
    pickSize,
    lastState,
    asLast,
    leftSays,
    goOn,
    startAgain,
    forget,
    close,
    back,
    goTo,
  }: WizardPicksParts,
  {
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
  }: WizardChoicesParts,
): WizardViewParts {
  /* What a step asks. Each step is a piece of the page of its own (its key), so a step never takes over the fields or
     the focus of the one before it. */
  function body(id: StepId): ComponentChild {
    if (id === 'repository') {
      askExisting();
      if (wizard.existing && keeps()) {
        return h(KeptRemotes, { key: id, folder: wizard.existing.folder, remotes: wizard.existing.remotes });
      }
      return h(Repository, {
        key: id,
        setup,
        notNow: true,
        changed: idle((focus?: string) => {
          focus ? show(focus) : draw(stage, view());
        }),
      });
    }
    if (id === 'size') {
      return h(
        Fragment,
        { key: id },
        wizard.helping ? null : h(Fields, { fields: catalogue.fields, chosen: answers.fields, choose: pickField }),
        h(Described, { described: wizard.described, describe, helping: !!wizard.helping, help }),
        ...(wizard.helping
          ? [asked()]
          : [
              wizard.described.trim()
                ? h(Proposals, {
                    proposed: proposed(),
                    none: 'Nothing fits these words. Choose above what the project is for.',
                    keep: pickProposed,
                    point,
                  })
                : null,
              h(Brought, {
                groups: fields()
                  .filter(field => !field.software)
                  .map(field => ({ field, tools: toolsOfFields([field.id], catalogue.tools) })),
                kept: answers.options,
                toggle: pickTool,
                point,
                kinds: answers.fields.includes(SOFTWARE)
                  ? h(Sizes, {
                      sizes: catalogue.sizes,
                      sizeId: answers.sizeId,
                      choose: pickSize,
                      press: pressSize,
                      label: 'Kind of software',
                    })
                  : null,
              }),
              /* the proposals take the place of the examples while something is typed */
              wizard.described.trim()
                ? null
                : h(Examples, {
                    fieldOf: id => catalogue.fields.find(field => field.id === id)?.label ?? '',
                    examples: catalogue.examples,
                    exampleId: answers.exampleId,
                    choose: pickExample,
                    press: pressExample,
                    empty: answers.empty,
                    chooseEmpty: pickEmpty,
                  }),
            ]),
      );
    }
    if (id === 'tools') {
      return h(Tools, {
        key: id,
        groups: fields()
          .filter(field => !field.software)
          .map(field => ({ field, tools: toolsSought(toolsOfFields([field.id], catalogue.tools), wizard.sought) })),
        kept: answers.options,
        toggle: pickTool,
        point,
        sought: wizard.sought,
        seek,
      });
    }
    if (id === 'technology' || id === 'delivery') {
      const usual = new Set(size()?.suggests);
      return h(Questions, {
        key: id,
        lines: linesOf(
          catalogue.questionsFor(answers.sizeId).filter(question => question.step === id),
          option => answers.options.has(option) || usual.has(option) || answers.touched.has(option),
          openQuestions,
          wizard.sought,
        ),
        chosen: answers.options,
        sought: wizard.sought,
        toggle: toggleOption,
        open: openQuestion,
        seek,
        says,
      });
    }
    if (id === 'recipes') {
      const all = offered();
      const root = catalogue.kind(SOLUTION);
      const brief = catalogue.briefKind ? catalogue.kind(catalogue.briefKind) : undefined;
      if (!all.length) {
        return h(NoRecipes, { key: id });
      }
      return h(Recipes, {
        key: id,
        lines: areasOf(catalogue.areas, all, answers.aside, openAreas, wizard.sought),
        offered: all.length,
        aside: answers.aside,
        sought: wizard.sought,
        kept: kept().length,
        tree: hierarchy(),
        name: answers.name,
        root,
        brief: brief && { name: catalogue.brief, icon: brief.icon, colour: brief.colour },
        toggle: toggleRecipe,
        all: keepAll,
        open: openArea,
        area: toggleArea,
        seek,
        points,
      });
    }
    const copied = example();
    return h(Naming, {
      key: id,
      name: answers.name,
      path: answers.path,
      branch: copied ? copied.branch : answers.branch,
      fixed: !!copied,
      folder: folderOf(answers.name, projects.makesIn.find(workspace => workspace.id === answers.workspace)?.folder),
      workspaces: projects.makesIn,
      chosen: answers.workspace,
      choose: id => {
        answers.workspace = id;
        askSoon();
        page.render(false);
      },
      refused: nameRefused(),
      icon: copied ? copied.icon : (size()?.icon ?? catalogue.kind(SOLUTION).icon),
      summary: copied ? `A copy of ${copied.name} · ${copied.summary}` : summary(),
      asked: copied
        ? [['It shows', copied.parts]]
        : answersOf(answers.sizeId ? catalogue.questionsFor(answers.sizeId) : [], answers.options),
      typed,
    });
  }
  /* the wizard as it is now */
  function view(): ComponentChild {
    const at = nth(STEPS, wizard.step);
    return h(Wizard, {
      labels: STEPS.map(step => step.label),
      step: wizard.step,
      reached: wizard.reached,
      sized: goesOn(answers),
      skipped: skipped(),
      creates: !stops().length,
      named:
        at.id === 'size'
          ? h(Named, {
              name: answers.name,
              refused: nameRefused(),
              typed: value => {
                typed('name', value);
              },
            })
          : null,
      summary: h(Summary, {
        name: answers.name.trim(),
        made: example() ? `A copy of ${example()?.name}` : summary(),
        place: started(answers) ? place() : '',
        repository: repositorySays(),
        stops: (started(answers) && acted()) || answers.name.trim() ? stops() : [],
        go: toStop,
        last: lastState(),
        asLast,
        gone: wizard.gone,
      }),
      left: at.id === 'size' && wizard.waiting ? h(Left, { ...leftSays(), goOn, again: startAgain }) : null,
      forget: at.id === 'size' && (wizard.entry.left || wizard.entry.last) ? forget : null,
      title: at.title,
      about: at.about,
      at: at.id,
      body: body(at.id),
      note:
        at.id === 'size' || at.id === 'name' || at.id === 'repository'
          ? ''
          : at.id === 'recipes'
            ? summary()
            : (size()?.label ?? ''),
      busy: wizard.busy,
      on: { close, back, step: goTo, next, create },
    });
  }
  /* what is typed in a field of the last step; a name that was refused is no longer said to be */
  function typed(field: 'name' | 'path' | 'branch', value: string): void {
    if (field === 'path') {
      answers.path = value;
    } else if (field === 'branch') {
      answers.branch = value;
    } else {
      answers.name = value;
      answers.named = 'typed';
    }
    wizard.refused = '';
    if (field !== 'branch') {
      askSoon();
    }
    /* the summary and what stops the project follow what is typed; the field keeps the focus */
    draw(stage, view());
  }
  function next(): void {
    if (wizard.busy || !goesOn(answers)) {
      return;
    }
    if (wizard.step === NAMING) {
      /* a name is asked for, and one no other project has: what the storage would refuse, said on its own step */
      wizard.pressed = true;
      if (nameRefused()) {
        page.render();
        return;
      }
    }
    if (wizard.step < LAST) {
      wizard.step = beside(wizard.step, 1);
      page.render();
      return;
    }
    create();
  }
  /* Makes the project of the answers as they are, on whatever step: a step that was not visited has what is usual
     (etalii.adp spec 125, FR-002 to FR-004). What stops it is said, on the step it is about. */
  function create(): void {
    if (wizard.busy) {
      return;
    }
    const [stop] = stops();
    if (stop) {
      toStop(stop);
      return;
    }
    void createProject();
  }
  /* goes to the step that something that stops the project is about, and says it there */
  function toStop(stop: Stop): void {
    if (wizard.busy) {
      return;
    }
    if (stop.step === 'repository') {
      setup.check();
      wizard.step = LAST;
    } else if (stop.step === 'location') {
      wizard.step = NAMING;
    } else {
      wizard.pressed = true;
      wizard.step = wizard.step === NAMING ? NAMING : 0;
    }
    page.render();
    if (stop.step === 'location') {
      $maybe<HTMLInputElement>('#wz-path', stage)?.focus();
    } else if (stop.step !== 'repository') {
      $maybe<HTMLInputElement>('#wz-name', stage)?.focus();
    }
  }
  return { view };
}
