/* The types of a component checked (etalii.adp spec 124, FR-004): by the compiler that comes with Plicea, which runs no
   code of the component, whenever a file it read changed. */
import type { FolderChecks } from '../../../../../../core/platform/service/statement';
import { checkTypeScript } from '../../../../../libraries/library-typescript/0.0.1/public';

/** Checks a component, unless its setting Check types is off. A folder without TypeScript says nothing. */
export const folderChecks: FolderChecks = async folder => {
  if (folder.settings.check === false) {
    return { findings: [], state: 'off' };
  }
  const { findings, errors, warnings, missing, version, checked } = await checkTypeScript(folder);
  return {
    findings,
    state: { errors, warnings, missing, ...(checked ? { by: `TypeScript ${version}` } : {}) },
  };
};
