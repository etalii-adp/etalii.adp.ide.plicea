/* No file of the repository holds a key to a service, nor what a scanner takes for one (Aikido's aws-access-token): a
   key is never written down, and data that happens to look like one, as base64 does now and then, is broken off in the
   middle of it, as two texts that are joined. */
import { runProgram } from './programs.mjs';

/* how the keys of the services begin, written for git grep and for RegExp alike */
const KEYS = [
  /* Amazon Web Services */
  '(A3T[A-Z0-9]|AKIA|AGPA|AIDA|AROA|AIPA|ANPA|ANVA|ASIA|ABIA|ACCA)[A-Z0-9]{16}',
  /* GitHub */
  'gh[pousr]_[A-Za-z0-9]{36}',
  'github_pat_[A-Za-z0-9_]{60}',
  /* Anthropic, Slack and Google */
  'sk-ant-[A-Za-z0-9_-]{20}',
  'xox[abprs]-[A-Za-z0-9-]{10}',
  'AIza[A-Za-z0-9_-]{35}',
  '-----BEGIN [A-Z ]*PRIVATE KEY-----',
].join('|');

/** What looks like a key in a text. */
export function keysIn(text) {
  return [...text.matchAll(new RegExp(KEYS, 'g'))].map(([key]) => key);
}

/** The lines of the repository's own files that hold what looks like a key. */
export function filesWithKeys() {
  /* 1 is git's answer that nothing was found; the key itself is not said, as the log of a build is read by others */
  const { status, stdout } = runProgram('git', ['grep', '-nIE', '--untracked', '-e', KEYS], {
    encoding: 'utf8',
  });
  if (status !== 0 && status !== 1) {
    /* a copy without its .git, as a download of the sources, was looked through before it was made */
    if (runProgram('git', ['rev-parse', '--git-dir'], { encoding: 'utf8' }).status !== 0) {
      return [];
    }
    throw new Error('git could not look through the files for keys.');
  }
  return stdout
    .split('\n')
    .filter(Boolean)
    .map(line => `${/^[^:]+:\d+/.exec(line)?.[0]}: looks like a key to a service; a key is never written down`);
}
