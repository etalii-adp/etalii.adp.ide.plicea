/* Several records as one, such as what each tool set brings by the type of a kind: a later one wins where two have a
   key, and one that is not there adds nothing. Object.assign over a list says the same, and loses the type
   (ADP-SAFETY-009). */
export function joined<T>(records: ReadonlyArray<Readonly<Record<string, T>> | undefined>): Record<string, T> {
  return Object.fromEntries(records.flatMap(record => Object.entries(record ?? {})));
}
