/* TODO */
import type { Item, ToolHost } from '../../../../../core/client/portal/tool/kit';
import type { NetRequest, Rule } from '../document';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Protocol, Suggestion } from '../format/protocol';
import { worded } from './page';
import type { Answer } from '../format/answer';
import { newShortGuid } from '../../../../../core/platform/ids';
import { nth } from '../../../../../core/platform/present';

/* what the field that suggests may hold for the request that is chosen, asked again where what it is asked by changed */
export function useSuggestions(
  host: ToolHost,
  item: Item,
  request: NetRequest | undefined,
  asks: string,
): { suggestions: readonly Suggestion[]; suggest: () => Promise<void> } {
  const [found, setFound] = useState<{ of: string; suggestions: readonly Suggestion[] }>({ of: '', suggestions: [] });
  const isAsked = useRef('');
  return {
    suggestions: found.of === asks ? found.suggestions : [],
    suggest: async (): Promise<void> => {
      if (!request || isAsked.current === asks) {
        return;
      }
      isAsked.current = asks;
      try {
        const suggestions = await host.service.call<Suggestion[]>(item, 'suggest', { request: request.id });
        setFound({ of: asks, suggestions });
      } catch (error) {
        isAsked.current = '';
        host.problems.failed(item, worded(error));
      }
    },
  };
}

/* the secrets this person set, by the ids of their variables */
export function useSecrets(
  host: ToolHost,
  item: Item,
): { isSet: (id: string) => boolean; setSecret: (variable: string, value: string) => void } {
  const [set, setSet] = useState<readonly string[]>([]);
  useEffect(() => {
    host.service.call<string[]>(item, 'secrets').then(setSet, () => {
      setSet([]);
    });
  }, [item.id]);
  return {
    isSet: (id: string) => set.includes(id),
    setSecret: (variable: string, value: string): void => {
      host.service.call<string[]>(item, 'set_secret', { variable, value }).then(setSet, (error: unknown) => {
        host.problems.failed(item, worded(error));
      });
    },
  };
}

/* checks made of what an answer is: its status, and what kind of thing it holds */
export function rulesOf(protocol: Protocol, answer: Answer): Rule[] {
  const type = answer.headers?.find(([name]) => name.toLowerCase() === 'content-type')?.[1].split(';')[0];
  const [first] = answer.received;
  return [
    ...(protocol.measures.includes('status') && answer.status
      ? [{ id: newShortGuid(), of: 'status', is: 'equals', value: answer.status } as const]
      : []),
    ...(protocol.measures.includes('header') && type
      ? [{ id: newShortGuid(), of: 'header', at: 'Content-Type', is: 'contains', value: type } as const]
      : []),
    ...(!protocol.measures.includes('status') && first?.text
      ? [
          {
            id: newShortGuid(),
            of: 'text',
            is: 'contains',
            value: nth(first.text.trim().split('\n'), 0).slice(0, 80),
          } as const,
        ]
      : []),
  ];
}
