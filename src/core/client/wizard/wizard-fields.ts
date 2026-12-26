/* What the fields of work a project is for bring to the New Project wizard (etalii.adp spec 127): the tools of the
   fields that are chosen, which of them a project starts with, and the questions that are asked. A field and a tool are
   what the catalogue hands out, made of what the tools say of themselves: nothing here names one. Nothing here draws or
   keeps anything. */
import { SOFTWARE } from '../../platform/kind';
import { switchOption, type Answers } from './wizard-answers';

/* what the wizard reads of a tool a project can start with */
export interface FieldTool {
  readonly id: string;
  readonly field: string;
  /* the choice that keeps it */
  readonly option: string;
  readonly usual: boolean;
  /* false where it does not run here: it is shown, and not kept */
  readonly here: boolean;
}

/* the tools of some fields, in the order of the catalogue; those of the field of software are reached through its
   questions and are none of these */
export const toolsOfFields = <T extends FieldTool>(fields: readonly string[], tools: readonly T[]): T[] =>
  tools.filter(tool => tool.field !== SOFTWARE && fields.includes(tool.field));
/* those of them that a search finds: every word that is typed is in the tool's name, its sentence or one of the words
   it is found by; all of them where nothing is typed */
export const toolsSought = <
  T extends { readonly label: string; readonly about: string; readonly keywords: readonly string[] },
>(
  tools: readonly T[],
  sought: string,
): T[] => {
  const words = sought.toLowerCase().split(/\s+/).filter(Boolean);
  return tools.filter(tool => {
    const said = [tool.label, tool.about, ...tool.keywords].join(' ').toLowerCase();
    return words.every(word => said.includes(word));
  });
};
/* the choices that keep them */
export const toolOptions = (fields: readonly string[], tools: readonly FieldTool[]): Set<string> =>
  new Set(toolsOfFields(fields, tools).map(tool => tool.option));

/* A field is chosen, or is no longer: a project can be for more than one. A field that is chosen brings the tools that
   are usual for it, but one a person switched themselves, which stays as they left it; one that is no longer chosen
   takes its tools with it, but those the kind of solution is asked about (asked), which are that kind's as well. The
   field of software goes with its kind of solution. A field in place of an example or an empty project starts from
   nothing but itself. */
export function chooseField(
  answers: Answers,
  field: string,
  tools: readonly FieldTool[],
  asked: ReadonlySet<string> = new Set(),
  /* false where the field comes with one tool a person kept, and brings no other */
  usual = true,
): void {
  if (answers.exampleId || answers.empty) {
    answers.exampleId = '';
    answers.empty = false;
    answers.options = new Set();
    if (answers.named === 'suggested') {
      answers.name = '';
      answers.named = 'typed';
    }
  }
  const mine = toolsOfFields([field], tools);
  if (answers.fields.includes(field)) {
    answers.fields = answers.fields.filter(one => one !== field);
    if (field === SOFTWARE) {
      /* what is left is the tools of the other fields */
      const stays = toolOptions(answers.fields, tools);
      answers.sizeId = '';
      answers.options = new Set([...answers.options].filter(option => stays.has(option)));
      return;
    }
    for (const tool of mine) {
      if (!(answers.sizeId && asked.has(tool.option) && answers.touched.has(tool.option))) {
        answers.options.delete(tool.option);
      }
    }
    return;
  }
  /* the first field after choices that were no field's starts from the tools alone */
  if (!answers.sizeId && !answers.fields.length) {
    answers.options = new Set();
  }
  answers.fields.push(field);
  for (const tool of mine) {
    if (usual && tool.usual && tool.here && !answers.touched.has(tool.option)) {
      answers.options.add(tool.option);
    }
  }
}

/* A tool is kept or put back by a person, and is theirs from then on; keeping one chooses its field. One that does
   not run here is not kept. */
export function keepTool(answers: Answers, tool: FieldTool, tools: readonly FieldTool[]): void {
  if (!tool.here) {
    return;
  }
  if (!answers.fields.includes(tool.field) && tool.field !== SOFTWARE) {
    chooseField(answers, tool.field, tools);
    answers.options.add(tool.option);
  } else if (!answers.options.delete(tool.option)) {
    answers.options.add(tool.option);
  }
  answers.touched.add(tool.option);
}

/* A proposal is kept, or put back (etalii.adp spec 127, contracts/proposals.md): its tool and the field of that tool,
   and nothing else, so the field brings none of its usual tools; a choice of the detailed way, or a tool of the field of
   software, chooses software with that choice made. A tool that does not run here is not kept. */
export function keepProposed(
  answers: Answers,
  proposal: { readonly tool?: string; readonly choice?: string },
  tools: readonly FieldTool[],
): void {
  const tool = tools.find(one => one.id === proposal.tool);
  const option = tool?.option ?? proposal.choice;
  if (!option || tool?.here === false) {
    return;
  }
  const field = tool?.field ?? SOFTWARE;
  if (!answers.fields.includes(field)) {
    chooseField(answers, field, tools, new Set(), false);
  }
  switchOption(answers, option);
}

/* the questions that are asked for the fields that are chosen: one that names no field is asked for every field */
export const askedForFields = <Q extends { readonly fields: readonly string[] }>(
  questions: readonly Q[],
  fields: readonly string[],
): Q[] =>
  questions.filter(question => !question.fields.length || question.fields.some(field => fields.includes(field)));

/* the card of a tool (wizard.tsx, ToolCard): 300 wide and at most 330 high, a little off the tool it is of */
export const CARD = { width: 300, height: 330, gap: 6 };
/* What the card of a tool says, and where it is, for the box of the tool it is of in a window of that size: under the
   tool where that fits, and over it where it does not; never past a side of the window. */
export function cardOf(
  tool: { readonly label: string; readonly about: string; readonly picture: string; readonly here: boolean },
  area: string,
  made: readonly string[],
  box: { readonly left: number; readonly top: number; readonly bottom: number },
  width: number,
  height: number,
): {
  label: string;
  about: string;
  picture: string;
  starts: string;
  here: boolean;
  top: number;
  left: number;
} {
  const under = box.bottom + CARD.gap + CARD.height <= height;
  return {
    label: tool.label,
    about: tool.about,
    /* from the page of the wizard, which is one folder into the pages */
    picture: tool.picture ? `../${tool.picture}` : '',
    starts: made.length
      ? `The project starts with ${made.map(name => `"${name}"`).join(' and ')}${area ? ` in ${area}` : ''}.`
      : '',
    here: tool.here,
    top: under ? box.bottom + CARD.gap : Math.max(CARD.gap, box.top - CARD.gap - CARD.height),
    left: Math.max(CARD.gap, Math.min(box.left, width - CARD.width - CARD.gap)),
  };
}
