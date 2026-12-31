/* Diagram of a Wardley map: the components of a value chain by how visible they are to the user (0 to 1, 1 the user)
   and how evolved (0 genesis to 1 commodity), and what needs what, by index */

import type { Noted } from '../../../../core/platform/notes/notes';

export interface WardleyComponent {
  /* the id Link gives it, where it is linked with an item of another document */
  id?: string;
  name: string;
  visibility: number;
  evolution: number;
  /* the user the chain starts with */
  user?: boolean | undefined;
  /* where it is evolving to */
  evolving?: number | undefined;
  link?: string | undefined;
}
export interface WardleyDocument extends Noted {
  components: WardleyComponent[];
  needs: Array<[component: number, needs: number]>;
}
