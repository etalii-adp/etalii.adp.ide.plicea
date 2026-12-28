/* a name nothing of a list has yet: the name itself, or with a number after it */
export const free = (name: string, taken: readonly string[]): string => {
  let made = name;
  for (let i = 2; taken.includes(made); i++) {
    made = `${name} ${i}`;
  }
  return made;
};
