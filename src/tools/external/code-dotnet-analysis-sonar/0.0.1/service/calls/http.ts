/* Asking the Web API of a SonarQube server, for the person whose token it is: every answer that is none is refused in
   words that say what to do. The token goes into the header of a request and nowhere else. */
import type { ToolCallIo } from '../../../../../../core/platform/service/tool-service';
import { ignored } from '../../../../../../core/log';

/** A SonarQube server as a call asks it. */
export interface Server {
  readonly address: string;
  get: <R>(path: string, query?: Readonly<Record<string, string | number>>) => Promise<R>;
}

/* how long an answer may take */
const ANSWER_MS = 60_000;

export const TOKEN_REFUSED =
  'SonarQube refuses the token: make a new user token under My Account > Security, and set it in Settings > Tools > .NET Sonar analysis.';

/** The SonarQube at an address, asked with the token of a person, each refusal in words they can act on. */
export function serverAt(io: ToolCallIo, address: string, token: string): Server {
  return {
    address,
    async get<R>(path: string, query: Readonly<Record<string, string | number>> = {}): Promise<R> {
      const asked = new URLSearchParams(Object.entries(query).map(([name, value]) => [name, String(value)]));
      let answer: Response;
      try {
        answer = await io.ask(`${address}/api/${path}?${asked}`, {
          headers: { authorization: `Bearer ${token}`, accept: 'application/json' },
          signal: AbortSignal.timeout(ANSWER_MS),
        });
      } catch (error) {
        const why = error instanceof Error ? error.message : String(error);
        throw new Error(/fetch failed|abort|timeout/i.test(why) ? `SonarQube does not answer at ${address}.` : why, {
          cause: error,
        });
      }
      if (answer.status === 401) {
        throw new Error(TOKEN_REFUSED);
      }
      const said = (await answer.json().catch(ignored('code-dotnet-analysis-sonar/http'))) as
        { errors?: ReadonlyArray<{ msg?: string }> } | undefined;
      if (!answer.ok || said === undefined) {
        const why = said?.errors?.map(one => one.msg).join(' ') ?? '';
        throw new Error(
          answer.status === 403
            ? `The token may not do this on SonarQube${why ? `: ${why}` : '.'}`
            : `SonarQube answered ${path} with ${answer.status}${why ? `: ${why}` : '.'}`,
        );
      }
      return said as R;
    },
  };
}
