/* Diagram of a Wardley map: the components of a value chain by how visible they are to the user (0 to 1, 1 the user)
   and how evolved (0 genesis to 1 commodity), and what needs what, by index */
export interface WardleyComponent {
  name: string;
  visibility: number;
  evolution: number;
  /* the user the chain starts with */
  user?: boolean;
  /* where it is evolving to */
  evolving?: number;
  link?: string;
}
export interface WardleyDocument {
  components: WardleyComponent[];
  needs: [component: number, needs: number][];
}
