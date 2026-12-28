/* A file of etalii.adp, where the specifications and the definitions of ADP are: a clone of it beside this one
   (`../etalii.adp`, as C:\git\adp holds them, and as the Build workflow checks them out), or the folder
   ETALII_ADP names. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const ETALII_ADP = process.env.ETALII_ADP ?? join('..', 'etalii.adp');

/* A file of the clone of etalii.adp beside this one, or ETALII_ADP's, with how to get one where it cannot be read. */
export function fromEtaliiAdp(path: string): string {
  try {
    return readFileSync(join(ETALII_ADP, ...path.split('/')), 'utf8');
  } catch (error) {
    throw new Error(
      `${path} of etalii.adp cannot be read from ${ETALII_ADP}: clone etalii.adp beside this repository, or name its folder in ETALII_ADP (${(error as Error).message})`,
      { cause: error },
    );
  }
}
