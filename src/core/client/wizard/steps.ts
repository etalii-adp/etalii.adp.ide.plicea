/* The steps of the wizard, and the folder a project gets. */
import { folderIn } from '../../storage/rules/names-and-paths';

export const STEPS = [
  {
    id: 'size',
    label: 'Project',
    title: 'What is the project for?',
    about: 'Choose one or more. Each brings the tools that are made for it.',
  },
  {
    id: 'tools',
    label: 'Tools',
    title: 'Which tools does it start with?',
    about: 'The tools of what the project is for. Keep the ones it starts with: every other can be added later.',
  },
  {
    id: 'technology',
    label: 'Technology',
    title: 'What is it built with?',
    about: 'Choose everything that applies. Each choice brings recipes for the hierarchy.',
  },
  {
    id: 'delivery',
    label: 'Delivery and quality',
    title: 'What does it need beside its code?',
    about: 'Choose everything that applies.',
  },
  {
    id: 'recipes',
    label: 'Recipes',
    title: 'Which recipes does it start from?',
    about:
      'A recipe is a set of elements that belong together. The ones you keep become the hierarchy, where you compose them further.',
  },
  { id: 'name', label: 'Name and location', title: 'What is it called?', about: 'Every project is a git repository.' },
  {
    id: 'repository',
    label: 'Repository',
    title: 'Where does its repository go?',
    about:
      'A remote keeps the commits somewhere else than here. Its address is set as origin; nothing is sent until you push.',
  },
] as const;
export type StepId = (typeof STEPS)[number]['id'];

/* the path a project gets when none is given: the storage makes the same of the name */
export const folderOf = (name: string, workspace = '~/git'): string =>
  folderIn(
    workspace,
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'project',
  );

/* how long one step takes to turn into another, and at what pace; nothing turns for who asked for less motion */
export const TURN: KeyframeAnimationOptions = { duration: 260, easing: 'cubic-bezier(.3,0,.2,1)' };
export const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
