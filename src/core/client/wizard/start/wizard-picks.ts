/* Going from step to step in the wizard, asking the assistant, and picking a kind of project and its size. */
import { $maybe, draw } from '../../portal/dom';
import { startWithSize } from '../choices';
import { cardOf, chooseField, keepProposed, keepTool, toolOptions } from '../wizard-fields';
import { go } from '../../portal/nav';
import { nonEmpty, nth } from '../../../platform/present';
import { STEPS } from '../steps';
import { asLastTime, isAsLastTime } from '../restored';
import { type ComponentChild, h } from 'preact';
import { Asked, Proposals, type Proposed, ToolCard } from '../wizard.tsx';
import { FIRST, type Proposal, proposalsOf, proposalsOfAnswers, questionsOf } from '../wizard-guide';
import type { ReadyWizardParts } from './wizard-told';

/** What the rest of it takes of this. */
export interface WizardPicksParts {
  readonly idle: <A extends unknown[]>(does: (...args: A) => void) => (...args: A) => void;
  readonly show: (selector: string) => void;
  readonly choose: (id: string) => void;
  readonly pickField: (id: string) => void;
  readonly describe: (text: string) => void;
  readonly help: () => void;
  readonly asked: () => ComponentChild;
  readonly proposed: () => Proposed[];
  readonly pickProposed: (id: string) => void;
  readonly point: (id: string | null, at?: HTMLElement) => void;
  readonly pickTool: (id: string) => void;
  readonly pickSize: (id: string, again: boolean) => void;
  readonly lastState: () => 'offered' | 'taken' | '';
  readonly asLast: (take: boolean) => void;
  readonly leftSays: () => { what: string; where: string };
  readonly goOn: () => void;
  readonly startAgain: () => void;
  readonly forget: () => void;
  readonly close: () => void;
  readonly back: () => void;
  readonly goTo: (to: number) => void;
}

/** Going from step to step in the wizard, asking the assistant, and picking a kind of project and its size. */
export function makeWizardPicks({
  page,
  stage,
  answers,
  catalogue,
  askedOf,
  wizard,
  leave,
  goesTo,
  skipped,
  beside,
  keptIn,
  size,
}: ReadyWizardParts): WizardPicksParts {
  /* draws the step again and leaves the focus on what was clicked */
  function show(selector: string): void {
    page.render(false);
    $maybe(selector, stage)?.focus();
  }
  function choose(id: string): void {
    if (id === answers.sizeId) {
      return;
    }
    const chosen = catalogue.sizes.find(size => size.id === id);
    if (!chosen) {
      return;
    }
    /* another kind of solution starts from what is usual for it, and is no copy of an example */
    startWithSize(answers, chosen, askedOf(chosen.id), catalogue.recipes, toolOptions(answers.fields, catalogue.tools));
    wizard.reached = 0;
  }
  /* while a project is being made, a click changes nothing */
  const idle =
    <A extends unknown[]>(does: (...args: A) => void) =>
    (...args: A): void => {
      if (!wizard.busy) {
        does(...args);
      }
    };
  const close = idle(() => {
    leave();
    go('projects');
  });
  /* goes on with the wizard that was left, at the step it was at */
  const goOn = idle(() => {
    if (!wizard.waiting) {
      return;
    }
    Object.assign(answers, wizard.waiting.answers);
    goesTo(wizard.waiting.remote);
    wizard.step = skipped().includes(wizard.waiting.step) ? beside(wizard.waiting.step, 1) : wizard.waiting.step;
    wizard.reached = wizard.step;
    wizard.gone = wizard.waiting.gone;
    wizard.saysGone = true;
    wizard.waiting = undefined;
    page.render();
  });
  const startAgain = idle(() => {
    wizard.waiting = undefined;
    delete wizard.entry.left;
    keptIn.write(wizard.entry);
    page.render();
  });
  const forget = idle(() => {
    wizard.waiting = undefined;
    wizard.entry = { version: wizard.entry.version };
    keptIn.forget();
    page.render();
  });
  /* what was being made, and at which step and when it was left */
  function leftSays(): { what: string; where: string } {
    const was = wizard.waiting?.answers;
    const days = Math.floor((Date.now() - Date.parse(wizard.entry.left?.at ?? '')) / 86_400_000);
    let when = `${days} days ago`;
    if (days <= 0) {
      when = 'today';
    } else if (days === 1) {
      when = 'yesterday';
    }
    let of = 'Empty project';
    if (was?.sizeId) {
      of = catalogue.sizes.find(one => one.id === was.sizeId)?.label ?? '';
    } else if (was?.exampleId) {
      of = `A copy of ${catalogue.examples.find(one => one.id === was.exampleId)?.name ?? ''}`;
    }
    if (was && !was.sizeId && was.fields.length) {
      of = catalogue.fields
        .filter(field => was.fields.includes(field.id))
        .map(field => field.label)
        .join(', ');
    }
    return {
      what: nonEmpty(was?.name.trim()) ?? 'A project without a name',
      where: `${of} · left at ${nth(STEPS, wizard.waiting?.step ?? 0).label}, ${when}`,
    };
  }
  /* the choices of the last project of this kind, or the usual ones again */
  const lastOfKind = () => (answers.sizeId ? wizard.entry.last?.kinds[answers.sizeId] : undefined);
  const lastState = (): 'offered' | 'taken' | '' => {
    const chosen = size();
    const last = lastOfKind();
    if (!chosen || !last) {
      return '';
    }
    const asked = askedOf(chosen.id);
    if (!isAsLastTime(answers, last, asked)) {
      return 'offered';
    }
    const usual = new Set(chosen.suggests);
    return answers.options.size === usual.size && [...usual].every(option => answers.options.has(option))
      ? ''
      : 'taken';
  };
  const asLast = idle((take: boolean) => {
    const chosen = size();
    const last = lastOfKind();
    if (!chosen || !last) {
      return;
    }
    if (take) {
      wizard.gone = asLastTime(answers, last, chosen, askedOf(chosen.id), catalogue.recipes);
      wizard.saysGone = true;
    } else {
      answers.touched.clear();
      startWithSize(
        answers,
        chosen,
        askedOf(chosen.id),
        catalogue.recipes,
        toolOptions(answers.fields, catalogue.tools),
      );
    }
    show('.wz-last');
  });
  /* a copy of an example is asked nothing between the first step and the last */
  const back = idle(() => {
    wizard.step = beside(wizard.step, -1);
    page.render();
  });
  const goTo = idle((to: number) => {
    wizard.step = to;
    page.render();
  });
  /* a field of work is chosen, or no longer; the project can be for more than one */
  const pickField = idle((id: string) => {
    chooseField(answers, id, catalogue.tools, askedOf(answers.sizeId));
    wizard.refused = '';
    wizard.reached = 0;
    show(`[data-field="${id}"]`);
  });
  /* The card of the tool that is pointed at or has the focus, over the page and no part of a step, so that showing it
     moves nothing. It is under the tool where there is room, and over it where there is none. */
  const cardAt = document.createElement('div');
  document.body.append(cardAt);
  draw(cardAt, h(ToolCard, { card: null }));
  function point(id: string | null, at?: HTMLElement): void {
    const tool = id && at ? catalogue.tools.find(one => one.id === id) : undefined;
    if (!tool || !at) {
      draw(cardAt, h(ToolCard, { card: null }));
      return;
    }
    const recipe = catalogue.recipes.find(one => one.id === tool.recipe);
    const made = (recipe?.elements ?? []).map(element => element.name);
    const box = at.getBoundingClientRect();
    draw(cardAt, h(ToolCard, { card: cardOf(tool, recipe?.area ?? '', made, box, innerWidth, innerHeight) }));
  }
  /* the tools and the choices that fit what is typed, as the page shows them */
  const fitting = (): Proposal[] =>
    wizard.helping
      ? proposalsOfAnswers(wizard.helping.said, catalogue.fields, catalogue.tools)
      : proposalsOf(wizard.described, catalogue.tools, catalogue.choices);
  /* the question that is asked, or after the last one what the answers propose */
  function asked(): ComponentChild {
    const now = wizard.helping ?? { at: 0, said: {} };
    const questions = questionsOf(catalogue.fields, catalogue.tools, now.said);
    const question = now.at < questions.length ? questions[now.at] : undefined;
    if (!question) {
      return h(Proposals, {
        proposed: proposed(),
        none: 'Nothing was chosen. Go back to the fields, or say what you want to do.',
        keep: pickProposed,
        point,
      });
    }
    const on = idle((passed: boolean) => {
      if (passed) {
        now.said[question.id] = [];
      }
      now.at++;
      page.render(false);
      ($maybe('.wz-say', stage) ?? $maybe('.wz-prop', stage) ?? $maybe('[data-help]', stage))?.focus();
    });
    return h(Asked, {
      title: question.title,
      at: now.at + 1,
      /* how many there are is known once the first is answered */
      of: Math.max(questions.length, now.at === 0 ? 2 : 0),
      answers: question.answers,
      chosen: now.said[question.id] ?? [],
      answer: idle((answer: string) => {
        const said = (now.said[question.id] ??= []);
        const at = said.indexOf(answer);
        at < 0 ? said.push(answer) : said.splice(at, 1);
        show(`[data-ans="${answer}"]`);
      }),
      on: {
        next: () => {
          on(false);
        },
        pass: () => {
          on(true);
        },
      },
    });
  }
  /* the questions are asked from the first, or left for the fields */
  const help = idle(() => {
    wizard.helping = wizard.helping ? null : { at: 0, said: { [FIRST]: [] } };
    wizard.described = '';
    point(null);
    page.render(false);
    $maybe(wizard.helping ? '.wz-say' : '[data-help]', stage)?.focus();
  });
  function proposed(): Proposed[] {
    const software = catalogue.fields.find(field => field.software);
    return fitting().flatMap(proposal => {
      const tool = catalogue.tools.find(one => one.id === proposal.tool);
      const choice = catalogue.choices.find(one => one.id === proposal.choice);
      const field = tool ? catalogue.fields.find(one => one.id === tool.field) : software;
      const option = tool?.option ?? choice?.id;
      const said = tool ?? choice;
      return said && option
        ? [
            {
              id: said.id,
              label: said.label,
              about: said.about,
              icon: tool?.icon ?? field?.icon ?? '',
              field: field?.label ?? '',
              why: wizard.helping
                ? `For ${proposal.reasons.join(', ')}`
                : `Fits ${proposal.reasons.map(word => `"${word}"`).join(', ')}`,
              here: tool?.here ?? true,
              kept: answers.options.has(option) && answers.fields.includes(field?.id ?? ''),
              tool: !!tool,
            },
          ]
        : [];
    });
  }
  const describe = idle((text: string) => {
    wizard.helping = null;
    wizard.described = text;
    page.render(false);
  });
  /* a proposal is kept, or put back */
  const pickProposed = idle((id: string) => {
    const proposal = fitting().find(one => (one.tool ?? one.choice) === id);
    if (proposal) {
      keepProposed(answers, proposal, catalogue.tools);
      wizard.refused = '';
      wizard.reached = 0;
      show(`[data-prop="${id}"]`);
    }
  });
  /* a tool of a field that is chosen is kept, or put back */
  const pickTool = idle((id: string) => {
    const tool = catalogue.tools.find(one => one.id === id);
    if (tool) {
      keepTool(answers, tool, catalogue.tools);
      show(`[data-tool="${id}"]`);
    }
  });
  /* a second click on a kind of solution goes on with it */
  const pickSize = idle((id: string, again: boolean) => {
    choose(id);
    if (again) {
      wizard.step = beside(0, 1);
      page.render();
    } else {
      show(`[data-size="${id}"]`);
    }
  });
  return {
    idle,
    show,
    choose,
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
  };
}
