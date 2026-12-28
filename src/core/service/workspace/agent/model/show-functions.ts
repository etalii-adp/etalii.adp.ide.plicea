/* The function with which a model is shown every function of one tool at once, where the functions of the tools are left
   for it to find (model.ts, defersTools). Anthropic's own search gives five functions at a time, by words, so a model
   that knows the tool, or read the name of a function in what the tool answered, may look for it and not be shown it
   among the hundreds there are. Naming the tool always works. What it answers names the functions, as Anthropic's
   custom tool search takes them, and its API puts what each does and takes in their place. */
import type { ModelFunction, ModelSettings } from '../model';
import { defersTools } from '../model';
import type { ModelTools } from './answers';

export const SHOW_FUNCTIONS = 'show_functions';

/** The functions as they are offered to a model: with the one that shows those of a tool, where they are deferred. */
export function showingTools(settings: ModelSettings, tools: ModelTools): ModelTools {
  if (!defersTools(settings, tools.tools)) {
    return tools;
  }
  const families = new Map<string, string[]>();
  for (const { name, family, deferrable } of tools.tools) {
    if (deferrable && family) {
      families.set(family, [...(families.get(family) ?? []), name]);
    }
  }
  if (!families.size) {
    return tools;
  }
  const show: ModelFunction = {
    name: SHOW_FUNCTIONS,
    description:
      'Shows you every function of one tool at once, so that you can call them. The name of a function begins with that of its tool: show tool_builder to call tool_builder_write_files. Use it as soon as you know which tool you need, and whenever a guide, an answer or a document names a function you were not shown.',
    parameters: {
      type: 'object',
      properties: {
        tool: {
          type: 'string',
          enum: [...families.keys()],
          description: 'The tool, by the name its functions begin with.',
        },
      },
      required: ['tool'],
    },
  };
  return {
    tools: [show, ...tools.tools],
    run: (name, args) => {
      if (name !== SHOW_FUNCTIONS) {
        return tools.run(name, args);
      }
      const tool = typeof args.tool === 'string' ? args.tool : '';
      const shows = families.get(tool);
      return Promise.resolve(
        shows
          ? { said: shows.join(', '), shows, step: `Looked at the functions of ${tool.replace(/_/g, ' ')}` }
          : { said: `No tool is called "${tool}". There are ${[...families.keys()].join(', ')}.`, failed: true },
      );
    },
  };
}
