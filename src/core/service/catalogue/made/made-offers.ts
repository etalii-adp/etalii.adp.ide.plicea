/* The kinds of a project the wizard offers, with their sizes, languages and options. */
import type { KindName } from '../../../platform/shapes';
import { userTools } from '../../../loader/set';
import { GROUP } from '../../../loader/system';
import type { Question, Size } from '../wizard-shapes';
import type { ToolKind, ToolOffer, ToolWord } from '../../../platform/kind';
import { SOFTWARE, type WizardLanguage, type WizardOption, type WizardPart } from '../../../platform/kind/wizard';

/** What the rest of it takes of this. */
export interface OffersMadeParts {
  readonly accepting: (area: string, ...named: KindName[]) => KindName[];
  readonly QUESTIONS: Question[];
  readonly WIZARD: readonly WizardPart[];
  readonly all: string[];
  readonly LANGUAGE_PARTS: readonly WizardLanguage[];
  readonly KINDS: readonly ToolKind[];
  readonly OFFERED: Array<{
    offer: ToolOffer;
    name: KindName;
    formerly?: readonly string[];
    label: string;
    icon: string;
    colour: string;
    stored?: string | readonly string[];
    also?: readonly string[];
    tool?: string;
    word?: ToolWord;
    takes?: readonly KindName[];
    system?: true;
    holdsFiles?: true;
    holdsGroups?: true;
    options?: Readonly<Record<string, readonly string[]>>;
    files?: boolean;
    text?: boolean;
    binary?: true;
    shownFromText?: boolean;
    inherits?: boolean;
    adopts?: boolean;
    run?: 'started' | 'queued';
    debugs?: readonly string[];
    outputs?: true;
    everywhere?: boolean;
    notes?: true;
    brief?: boolean;
    areas?: readonly string[];
  }>;
  readonly SIZES: Size[];
}

/** The kinds of a project the wizard offers, with their sizes, languages and options. */
export function offersMade(): OffersMadeParts {
  /* the user portal's tools, as the entry point gave them (src/core/loader/set.ts) */
  const KINDS = userTools().kinds;
  const OFFERED = userTools().offered.flatMap(kind => (kind.offer ? [{ ...kind, offer: kind.offer }] : []));
  const WIZARD = userTools().wizard;
  /* the kinds an area takes: those it names, and those whose tools say they go in it (tool.ts, areas), and groups */
  const accepting = (area: string, ...named: KindName[]): KindName[] => [
    ...named,
    ...KINDS.filter(kind => kind.areas?.includes(area)).map(kind => kind.name),
    GROUP,
  ];
  /* from small to large */
  const SIZES: Size[] = [
    {
      id: 'console',
      label: 'Console application',
      icon: 'terminal',
      scale: 1,
      field: SOFTWARE,
      about: 'A command-line tool or a job that runs and ends.',
      parts: ['One application', 'Its commands'],
      suggests: ['csharp', 'tests', 'docs'],
    },
    {
      id: 'web',
      label: 'Web application',
      icon: 'window',
      scale: 2,
      field: SOFTWARE,
      about: 'A site or a web app: its pages, the service behind them, and its data.',
      parts: ['A web client', 'One service', 'A database'],
      suggests: ['typescript', 'react', 'postgres', 'paas', 'tests', 'cicd', 'docs'],
    },
    {
      id: 'mobile',
      label: 'Mobile app',
      icon: 'phone',
      scale: 3,
      field: SOFTWARE,
      about: 'An app for phones and tablets, and the service it talks to.',
      parts: ['A mobile app', 'One service', 'A database'],
      suggests: ['typescript', 'reactnative', 'postgres', 'paas', 'tests', 'cicd'],
    },
    {
      id: 'service',
      label: 'Backend service',
      icon: 'server',
      scale: 4,
      field: SOFTWARE,
      about: 'An API or a worker without a user interface of its own.',
      parts: ['One service', 'Its API', 'A database'],
      suggests: ['csharp', 'postgres', 'kubernetes', 'tests', 'cicd', 'docs'],
    },
    {
      id: 'distributed',
      label: 'Distributed system',
      icon: 'org',
      scale: 5,
      field: SOFTWARE,
      about: 'Several services that talk through APIs and messages, each released by itself.',
      parts: ['A gateway', 'Services and workers', 'Messaging', 'Environments'],
      suggests: [
        'csharp',
        'typescript',
        'react',
        'postgres',
        'redis',
        'kafka',
        'kubernetes',
        'tests',
        'cicd',
        'environments',
        'docs',
      ],
    },
    {
      id: 'platform',
      label: 'Platform solution',
      icon: 'cloud',
      scale: 6,
      field: SOFTWARE,
      about: 'A whole solution on a platform as a service: data, AI, portals and delivery in one hierarchy.',
      parts: ['Data and a domain model', 'AI', 'Portals and apps', 'Managed services', 'Delivery'],
      suggests: [
        'csharp',
        'python',
        'typescript',
        'react',
        'postgres',
        'lakehouse',
        'kafka',
        'paas',
        'llm',
        'ml',
        'tests',
        'cicd',
        'environments',
        'docs',
        'validation',
      ],
    },
  ];
  const all: string[] = [];
  const options = (...rows: Array<[id: string, label: string, about: string]>): NonNullable<Question['options']> =>
    rows.map(([id, label, about]) => ({ id, label, about }));
  /* the languages of the tools in the build, in their order */
  const LANGUAGE_PARTS: readonly WizardLanguage[] = WIZARD.flatMap(part => part.languages ?? []).sort(
    (a, b) => a.at - b.at,
  );
  /* the options of a question that the tools in the build bring, in their order */
  const OPTIONS: readonly WizardOption[] = WIZARD.flatMap(part => part.options ?? []);
  const brought = (question: string): NonNullable<Question['options']> =>
    options(
      ...OPTIONS.filter(option => option.question === question)
        .sort((a, b) => a.at - b.at)
        .map((option): [string, string, string] => [option.id, option.label, option.about]),
    );
  const LANGUAGES = options(
    ...LANGUAGE_PARTS.map((language): [string, string, string] => [language.id, language.label, language.about]),
  );
  const WEB = brought('web');
  const MOBILE = brought('mobile');
  const DATA = brought('data');
  const MESSAGING = brought('messaging');
  const HOSTING = brought('hosting');
  const AI = brought('ai');
  /* knowledge management: one option for each of the ADP tools a team thinks with, as each tool offers itself
     (the offered of each tool.ts, as src/core/loader/packaged.ts orders them) */
  const KNOWLEDGE = options(
    ...OFFERED.map(({ offer }): [string, string, string] => [`km-${offer.id}`, offer.option, offer.about]),
  );
  const DELIVERY = brought('delivery');
  const QUESTIONS: Question[] = [
    {
      id: 'language',
      step: 'technology',
      title: 'Languages and runtimes',
      about: 'What the code is written in.',
      options: LANGUAGES,
      sizes: all,
      fields: [SOFTWARE],
    },
    {
      id: 'web',
      step: 'technology',
      title: 'Web front end',
      about: 'What the pages are built with.',
      options: WEB,
      sizes: ['web', 'distributed', 'platform'],
      fields: [SOFTWARE],
    },
    {
      id: 'mobile',
      step: 'technology',
      title: 'Mobile',
      about: 'What the app is built with.',
      options: MOBILE,
      sizes: ['mobile', 'platform'],
      fields: [SOFTWARE],
    },
    {
      id: 'data',
      step: 'technology',
      title: 'Data',
      about: 'Where the solution keeps what it knows.',
      options: DATA,
      sizes: ['web', 'mobile', 'service', 'distributed', 'platform'],
      fields: [SOFTWARE],
    },
    {
      id: 'messaging',
      step: 'technology',
      title: 'Messaging',
      about: 'How its parts tell each other what happened.',
      options: MESSAGING,
      sizes: ['service', 'distributed', 'platform'],
      fields: [SOFTWARE],
    },
    {
      id: 'hosting',
      step: 'technology',
      title: 'Hosting',
      about: 'Where it runs.',
      options: HOSTING,
      sizes: ['web', 'mobile', 'service', 'distributed', 'platform'],
      fields: [SOFTWARE],
    },
    {
      id: 'ai',
      step: 'technology',
      title: 'AI',
      about: 'What it uses models for.',
      options: AI,
      sizes: all,
      fields: [SOFTWARE],
    },
    {
      id: 'knowledge',
      step: 'technology',
      title: 'Knowledge management',
      about: 'What the team thinks, plans and decides with.',
      options: KNOWLEDGE,
      sizes: all,
      fields: [SOFTWARE],
    },
    {
      id: 'delivery',
      step: 'delivery',
      title: 'Delivery and quality',
      about: 'What the project needs beside its code.',
      options: DELIVERY,
      sizes: all,
      fields: [SOFTWARE],
    },
  ];
  return { accepting, QUESTIONS, WIZARD, all, LANGUAGE_PARTS, KINDS, OFFERED, SIZES };
}
