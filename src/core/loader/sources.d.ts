/* What scripts/tools.mjs makes of the tools' folders while a bundle is made (toolSources), which no file holds: the
   tools as the unit tests and the programs they build take them, and what Plicea lends the code of a package it loads.
   Only the modules that compose what an entry point is given import them (checks.mjs). */
/* oxlint-disable typescript/consistent-type-imports -- an ambient module may not import a relative path, so its types are
   taken with import() */
declare module 'plicea:tools' {
  /* the tools of every set, each from its folder */
  export const TOOLS: ReadonlyArray<import('./packaged').SourceTool<unknown>>;
  /* the schemas the settings schemas of the user portal's tools are made of */
  export const COMMON: readonly object[];
}
declare module 'plicea:test-tools' {
  /* the tools of the tests (test/support/tools/README.md) */
  export const TOOLS: ReadonlyArray<import('./packaged').SourceTool<unknown>>;
  export const COMMON: readonly object[];
}
declare module 'plicea:page-tools' {
  /* what a page says of the tools of each set before it loads them, from their folders (src/core/loader/client/page-tools.ts) */
  export const USER: ReadonlyArray<import('./client/page-tools').PageTool>;
  export const ADMIN: ReadonlyArray<import('./client/page-tools').PageTool>;
  export const BASE: ReadonlyArray<import('./client/page-tools').PageTool>;
}
/* the texts of files of a package of npm that are read and never run, as the declarations of a language, by their paths
   from the folder that is named: package-texts:<package>/<folder>/<names with *> (scripts/package-texts.mjs) */
declare module 'package-texts:*' {
  export const texts: Readonly<Record<string, string>>;
}
/* the texts of the files of a folder beside the module, by their paths from it without the .txt they are kept with:
   folder-texts:<folder> (scripts/folder-texts.mjs) */
declare module 'folder-texts:*' {
  export const texts: Readonly<Record<string, string>>;
}
/* Plicea's own sources, with what it lends the code of a tool, as the worker of the Tool builder holds them
   (scripts/plicea-sources.mjs) */
declare module 'plicea:sources' {
  export const sources: () => Promise<{
    readonly files: Readonly<Record<string, string>>;
    readonly lent: { readonly client: readonly string[]; readonly service: readonly string[] };
    readonly held: readonly string[];
    readonly formerly: Readonly<Record<string, string>>;
  }>;
}
declare module 'plicea:lent/client' {
  /* what the pages lend a package's code at once, and what when it first takes it */
  export const MODULES: import('./loaded').LentModules;
  export const MODULES_LATER: import('./loaded').LentLater;
}
declare module 'plicea:lent/service' {
  /* what the service lends a package's code */
  export const MODULES: import('./loaded').LentModules;
}
declare module 'plicea:lent/service-later' {
  /* the same, each brought when a package first takes it, as a page that loads service sides lends them */
  export const MODULES_LATER: import('./loaded').LentLater;
}
declare module 'plicea:lent/serve' {
  /* what the program and the worker lend the services of the storage contract a package answers */
  export const MODULES: import('./loaded').LentModules;
}
