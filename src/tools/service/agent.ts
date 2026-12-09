/* What a tool offers the agent a person set (the MCP half of a tool's agent statement, as the analysis of
   bring-your-own agents put it; an experiment, without a specification yet): what the agent is told of the tool's
   documents, how a document reads to it, and the functions it may call on one. A function works on the document of
   one item, as the tool's own file holds it, and answers in words what it found or did; one that changes the document
   answers the document as it is afterwards, which the program writes as one command of the person who asked, so that
   Undo takes it back and every canvas that shows it follows. Nothing here reads a disk or knows a model. */

/** The parameters of a function, as JSON Schema describes an object: what the models' APIs and MCP take alike. */
export interface AgentParameters {
  readonly type: 'object';
  readonly properties: Readonly<Record<string, AgentParameter>>;
  readonly required?: readonly string[];
}
export interface AgentParameter {
  readonly type: 'string' | 'number' | 'integer' | 'boolean' | 'array';
  readonly description: string;
  readonly enum?: readonly string[];
  readonly items?: { readonly type: 'string' | 'number' };
}

/** What a function answers: its words, and the document as it is afterwards where it changed it, with the name of
    the command that writes it, as History lists it. */
export interface AgentDone<D> {
  readonly said: string;
  readonly document?: D;
  readonly label?: string;
}

export interface AgentFunction<D> {
  /* letters, digits and _, as every API takes a function's name; the program puts the tool's name before it */
  readonly name: string;
  readonly description: string;
  readonly parameters: AgentParameters;
  /* runs on the document of one item; a mistake in what was asked is thrown as an Error, whose words the agent is
     answered with */
  readonly run: (document: D, args: Readonly<Record<string, unknown>>) => AgentDone<D>;
}

export interface AgentForm<D> {
  /* the name its functions are known by, before their own: letters, digits and _ */
  readonly name: string;
  /* what the agent is told of the documents of the kind, once, beside what Plicea tells it */
  readonly about: string;
  /* a document from the text of its file, and the text of its file from a document */
  readonly read: (text: string) => D;
  readonly write: (document: D) => string;
  /* the document as the agent reads it: what it holds, in words and lists a model reads well */
  readonly describe: (document: D) => string;
  readonly functions: readonly AgentFunction<D>[];
}
