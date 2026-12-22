/* What the run widget of the title bar looks like (runs.ts): the chosen configuration's icon and name with the arrow
   that opens the list, and the list itself, as Rider's: Recent Configurations, each line with its icon and name and,
   at its end, Run and Debug; and All Configurations with how many there are, which opens every configuration under the
   heading of its kind. The lines are lines of a menu (.mi), so the list is worked as every menu is. */
import type { VNode } from 'preact';
import { useState } from 'preact/hooks';
import { ico } from '../symbols';
import { type RunConfiguration, pressKeys } from '../tool/kit';

export const RunWidget = ({ label, icon }: { label: string; icon: string }): VNode => (
  <>
    {ico(icon, 'c-green')}
    <span>{label}</span>
    {ico('dropdown')}
  </>
);

/* one configuration: a click chooses it; Run and Debug at its end start it */
const Line = ({
  one,
  on,
  choose,
  start,
}: {
  one: RunConfiguration;
  on: boolean;
  choose: () => void;
  start: (debug: boolean) => void;
}): VNode => (
  <div
    class={'mi run-line' + (on ? ' primary' : '')}
    role="menuitem"
    tabIndex={0}
    onClick={choose}
    onKeyDown={pressKeys(choose)}
  >
    <span class="lead">{ico(one.icon)}</span>
    <span>{one.label}</span>
    <span class="run-acts">
      <span
        role="button"
        tabIndex={0}
        class="ib c-green"
        title={`Run ${one.label}`}
        aria-label={`Run ${one.label}`}
        onClick={event => {
          event.stopPropagation();
          start(false);
        }}
        onKeyDown={pressKeys(() => {
          start(false);
        })}
      >
        {ico('play')}
      </span>
      {one.debug ? (
        <span
          role="button"
          tabIndex={0}
          class="ib c-green"
          title={`Debug ${one.label}`}
          aria-label={`Debug ${one.label}`}
          onClick={event => {
            event.stopPropagation();
            start(true);
          }}
          onKeyDown={pressKeys(() => {
            start(true);
          })}
        >
          {ico('bug')}
        </span>
      ) : null}
    </span>
  </div>
);

export const RunsMenu = ({
  recent,
  all,
  chosen,
  choose,
  start,
}: {
  recent: readonly RunConfiguration[];
  all: readonly RunConfiguration[];
  chosen: string | undefined;
  choose: (one: RunConfiguration) => void;
  start: (one: RunConfiguration, debug: boolean) => void;
}): VNode => {
  const [open, setOpen] = useState(false);
  const groups = [...new Set(all.map(one => one.group))];
  return (
    <div class="menu runs" role="menu">
      {all.length ? (
        <>
          <div class="mhead">Recent Configurations</div>
          {recent.map(one => (
            <Line
              key={one.id}
              one={one}
              on={one.id === chosen}
              choose={() => {
                choose(one);
              }}
              start={debug => {
                start(one, debug);
              }}
            />
          ))}
          <div class="msep"></div>
          <div
            class={'mi' + (open ? ' open' : '')}
            role="menuitem"
            tabIndex={-1}
            onClick={event => {
              event.stopPropagation();
              setOpen(was => !was);
            }}
          >
            <span class="lead"></span>
            <span>All Configurations</span>
            <span class="mi-hint">{all.length}</span>
            {ico(open ? 'dropdown' : 'chev', 'more')}
          </div>
          {open
            ? groups.map(group => (
                <>
                  <div class="mhead" key={'h' + group}>
                    {group}
                  </div>
                  {all
                    .filter(one => one.group === group)
                    .map(one => (
                      <Line
                        key={'a' + one.id}
                        one={one}
                        on={one.id === chosen}
                        choose={() => {
                          choose(one);
                        }}
                        start={debug => {
                          start(one, debug);
                        }}
                      />
                    ))}
                </>
              ))
            : null}
        </>
      ) : (
        <div class="mhead">Nothing in this project can be run</div>
      )}
    </div>
  );
};
