/* How an entry recurs, in the Properties: one of the usual rules, or what makes up another: every so many weeks, on
   which weekdays, and until when. */
import {
  type PropField,
  type PropGroup,
  type PropRow,
  type Sheets,
  choice,
  numbered,
  typed,
} from '../../../../../../core/client/portal/tool/kit';
import type { CalendarDocument } from '../../document';
import { DAY, WEEKDAYS, dayText, readDay, weekdayOf } from '../../disk/days';
import { type Entry, ruleOf, spanOf } from '../../format/occurrences';
import { rulesFor, setSaid } from '../../format/operations';
import { MOST_EVERY, MOST_TIMES, type Rule, ruleText } from '../../format/repeats';

const whole = (text: string, most: number): number | undefined => {
  const said = Number(text);
  return Number.isInteger(said) && said >= 1 && said <= most ? said : undefined;
};

/** The rows of how an entry recurs. */
export function repeating(entry: Entry, { change, locked }: Sheets<CalendarDocument>): PropGroup {
  const { id, repeats = '' } = entry;
  const rule = ruleOf(entry);
  const set = (text: string): void => void change(d => void setSaid(d, id, 'repeats', text));
  /* the rule with a part of it changed, or taken away */
  const changed = (part: Partial<Rule>, without: ReadonlyArray<keyof Rule> = []): void => {
    if (rule) {
      const kept = Object.fromEntries(
        Object.entries({ ...rule, ...part }).filter(([key]) => !without.includes(key as keyof Rule)),
      );
      set(ruleText({ unit: rule.unit, every: rule.every, ...kept }));
    }
  };
  const usual = rulesFor(entry);
  /* what is chosen of the usual rules, whatever its end */
  const { until: _until, times: _times, ...endless } = rule ?? { unit: 'day' as const, every: 1 };
  const own = rule ? ruleText(endless) : repeats;
  const known = usual.some(([value]) => value === own);
  const rows: PropRow[] = [
    [
      'Repeats',
      choice(
        own,
        known ? usual : [...usual, [own, rule ? `Custom: ${own}` : own]],
        text => {
          set(text);
        },
        locked,
      ),
    ],
  ];
  if (rule) {
    const start = spanOf(entry)?.start ?? 0;
    const weekdays = rule.weekdays?.length ? rule.weekdays : [weekdayOf(Math.floor(start / DAY))];
    const named = WEEKDAYS.map((name, at) => [String(at), name] as const);
    const until: PropField = {
      field: rule.until === undefined ? '' : dayText(rule.until),
      input: 'date',
      lock: locked,
      set: text => {
        const day = text ? readDay(text) : undefined;
        if (!text) {
          changed({}, ['until']);
        } else if (day !== undefined && Number(text.slice(0, 4)) >= 1000) {
          changed({ until: day }, ['times']);
        }
      },
    };
    rows.push(
      [
        'Every',
        numbered(
          String(rule.every),
          text => {
            const every = whole(text, MOST_EVERY);
            if (every) {
              changed({ every });
            }
          },
          locked,
          { min: 1, max: MOST_EVERY, unit: rule.every === 1 ? rule.unit : `${rule.unit}s` },
        ),
      ],
      ...(rule.unit === 'week'
        ? [
            [
              'On',
              {
                many: named.filter((_, at) => weekdays.includes(at)),
                options: named.filter((_, at) => !weekdays.includes(at)),
                add: day => {
                  changed({ weekdays: [...weekdays, Number(day)].sort((a, b) => a - b) });
                },
                remove: day => {
                  const left = weekdays.filter(one => one !== Number(day));
                  changed(left.length ? { weekdays: left } : {});
                },
                lock: locked,
              },
            ] satisfies PropRow,
          ]
        : []),
      ['Until', until],
      [
        'Times',
        numbered(
          rule.times === undefined ? '' : String(rule.times),
          text => {
            const times = whole(text, MOST_TIMES);
            if (times) {
              changed({ times }, ['until']);
            } else if (!text) {
              changed({}, ['times']);
            }
          },
          locked,
          { min: 1, max: MOST_TIMES, hint: 'Without an end' },
        ),
      ],
      ['Rule', typed(repeats, set, locked)],
    );
    if (entry.skips?.length) {
      rows.push([
        'Skips',
        {
          many: entry.skips.map(day => [day, day] as const),
          options: [],
          add: () => undefined,
          remove: day =>
            void change(d => {
              const one = d.entries.find(other => other.id === id);
              const left = one?.skips?.filter(other => other !== day) ?? [];
              if (one && left.length) {
                one.skips = left;
              } else if (one) {
                delete one.skips;
              }
            }),
          lock: locked,
        },
      ]);
    }
  }
  return ['Recurring', rows];
}
