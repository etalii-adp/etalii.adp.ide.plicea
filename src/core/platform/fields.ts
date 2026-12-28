/* The members of an object by their names, for code that goes through them all. Object.keys says no more of a name than
   that it is a text, as an object may hold more than its type tells, so it is not asserted to be more
   (ADP-COLLECTION-002 of etalii.adp's TypeScript guiding principles): these say what the names are, for an object that
   the code wrote out itself and that holds nothing else. */
export function namesIn<T extends object>(of: T): Array<Extract<keyof T, string>> {
  const names: Array<Extract<keyof T, string>> = [];
  for (const name in of) {
    if (Object.hasOwn(of, name)) {
      names.push(name);
    }
  }
  return names;
}
/* a member that is there: its name, and its value, which is not undefined */
type Member<T extends object, K extends keyof T = Extract<keyof T, string>> = [
  name: K,
  value: Exclude<T[K], undefined>,
];
const isThere = <V>(value: V): value is Exclude<V, undefined> => value !== undefined;
/* the same, each name with its value; a member that is undefined is as one that is not there */
export const membersIn = <T extends object>(of: T): Array<Member<T>> =>
  namesIn(of).flatMap(name => {
    const value = of[name];
    return isThere(value) ? [[name, value]] : [];
  });

/* what `stated` gives: the members that may be undefined are ones that may be left out */
type Stated<T> = { [K in keyof T as undefined extends T[K] ? never : K]: T[K] } & {
  [K in keyof T as undefined extends T[K] ? K : never]?: Exclude<T[K], undefined>;
};
/* The members of an object without those that are undefined, for what tells a member that is undefined from one that is
   not there, as the types of the browser, of protobuf and of Preact do (ADP-CONFIG-002). */
export const stated = <T extends object>(of: T): Stated<T> => knownAs<Stated<T>>(Object.fromEntries(membersIn(of)));

/* An object as a table of whatever it holds, for code that reads or writes its members by names it was given. It is the
   same object, so what is written is written in it, and what is read has to be looked at before it is used. */
export const fieldsOf = (of: object): Record<string, unknown> => of as Record<string, unknown>;

/* The other way about: an object as what the code knows it to be where its type cannot say so, because the lines above
   have just looked at its members one by one, because it was put together member by member, or because a package or the
   build wrote it in that form. The place that calls it says which, where it is not plain to see. */
/* oxlint-disable-next-line typescript/no-unnecessary-type-parameters -- the caller, or the place it is given to, says what the object is */
export const knownAs = <T extends object>(of: object): T => of as T;
