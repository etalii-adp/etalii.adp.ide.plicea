/* Help, About Plicea: what Plicea is, which version, where it runs, the open-source software it is made of, and whose it
   is, laid out as the About dialog of a JetBrains IDE is, with the start page's point cloud as its picture. */
import { h } from 'preact';
import { base } from '../../pages';
import { copy, dialog } from '../../dialogs/popups';
import { AboutBody } from './about.tsx';
import type { AboutFacts } from './about-shared';
import { inApp } from './app';
import { dayOf, runtimeOf } from '../runtime';
import { pageStorage } from '../storage';

/* the day and the commit the pages were built from (build.mjs); a build that knows no commit names none */
declare const PLICEA_BUILT: string | undefined;
declare const PLICEA_COMMIT: string | undefined;

/* What the About dialog says of this Plicea: its version, when and from which commit it was built, and what it runs
   on. */
export function aboutFacts(): AboutFacts {
  const built = typeof PLICEA_BUILT === 'string' && PLICEA_BUILT ? `Built on ${dayOf(PLICEA_BUILT)}` : 'Built locally';
  const commit = typeof PLICEA_COMMIT === 'string' && PLICEA_COMMIT ? `, from commit ${PLICEA_COMMIT.slice(0, 7)}` : '';
  /* the program serves its pages with the storage they talk to (frame.mjs); the online version's pages carry none */
  const served = document.documentElement.dataset.storage;
  return {
    version: pageStorage().catalogue.product || 'dev',
    built: built + commit,
    runtime: runtimeOf(navigator.userAgent, inApp()),
    storage: served
      ? 'Workspace served by the Plicea program'
      : 'Online version of Plicea, which runs entirely in this browser',
  };
}

/* the address of the page of the open-source software, in the documentation beside the pages: plicea.net/docs/open-source/
   for the online version, and the same address of the program for a workspace */
export const openSourcePage = (): string => new URL(`${base}docs/open-source/`, location.href).href;

/* the text Copy and Close puts on the clipboard, as the dialog says it */
export const aboutText = (facts: AboutFacts): string =>
  [
    `Plicea ${facts.version}`,
    facts.built,
    '',
    `Runtime: ${facts.runtime}`,
    `Storage: ${facts.storage}`,
    '',
    'Copyright © 2026 Peter Vrenken',
  ].join('\n');

/* Shows the About dialog, which copies what it says when it is closed. */
export function openAbout(): void {
  const facts = aboutFacts();
  dialog(
    'About Plicea',
    h(AboutBody, { facts, openSource: openSourcePage() }),
    'Copy and Close',
    () => {
      copy(aboutText(facts));
    },
    'Close',
  );
}
