/* The environment the program was started in: the one module that reads it (ADP-RUNTIME-001; Peter, 2026-12-28). What
   needs a variable, or hands the environment on to a program it starts, asks here, as the file system is asked through
   files.ts. What the variables say of how the program is deployed is read and checked by deploymentOf
   (service/workspace/deployment.ts), and the rest by faultIn, both as the program starts, which it does not where one
   is wrong. In the worker of the online version there is no environment, and every variable is unset. */
import { LOG_LEVELS, logLevelOf } from './log';

/** The variables of an environment by their names; undefined where one is not set. */
export type Environment = Readonly<Record<string, string | undefined>>;

/* the level the program's records are kept from (src/service/logging.ts) */
const LOG = 'PLICEA_LOG';
/* the file every start of git is written to, with how long it took (git/program/run.ts) */
const GIT_TRACE = 'PLICEA_GIT_TRACE';
/* the name it had before it was Plicea's, which is still read (docs/naming.md) */
const FORMER_GIT_TRACE = 'ADP_GIT_TRACE';

/** The environment as it is now. */
export const environment = (): Environment => process.env;

/** What the environment says of the level the records are kept from. */
export const logLevelSet = (env: Environment = environment()): string | undefined => env[LOG]?.trim();
/** The file the environment names for the starts of git; undefined where none are written. */
export const gitTraceSet = (env: Environment = environment()): string | undefined =>
  env[GIT_TRACE] ?? env[FORMER_GIT_TRACE];

/** What is wrong with the variables that are no part of the deployment, in words; undefined where nothing is. */
export function faultIn(env: Environment): string | undefined {
  const level = logLevelSet(env);
  return level && !logLevelOf(level) ? `${LOG} is "${level}", which is none of ${LOG_LEVELS.join(', ')}.` : undefined;
}
