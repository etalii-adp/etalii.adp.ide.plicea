/* The numbers of versions. */

/** The version after one, with its last number raised. */
export const nextOf = (version: string): string => {
  const [major = 0, minor = 0, patch = 0] = version.split('.').map(part => Number.parseInt(part, 10) || 0);
  return `${major}.${minor}.${patch + 1}`;
};
