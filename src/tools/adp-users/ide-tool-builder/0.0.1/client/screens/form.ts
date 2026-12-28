/* What the form of the Tool builder offers to choose from. */

import { COLOURS } from '../../document';
import { PURPOSES, type Purpose } from '../../../../../../core/platform/kind/wizard';
export const purposes = Object.entries(PURPOSES).map(([key, one]) => [key as Purpose, one.name] as const);

export const colours = COLOURS.map(one => [one, one[0]?.toUpperCase() + one.slice(1)] as const);

export const PLACE = { web: 'The online version', local: 'The program on a computer' } as const;
