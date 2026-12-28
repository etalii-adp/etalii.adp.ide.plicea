/* What the list of its features looks like. */
import { counted } from '../opened';
import type { VNode } from 'preact';
import type { Known, SpecKitShown } from '../use-spec-kit-view';
import { Card } from '../task-row.tsx';
import { STAGES, type Stage } from '../../format/project';
import { Dropdown } from '../../../../../../../core/client/portal/tool/kit';
import { namesIn } from '../../../../../../../core/platform/fields';

/** Every feature of a project, searched and filtered. */
export function Features({ view }: { view: SpecKitShown }): VNode {
  const { look, setLook, known, open } = view;
  const words = look.search.trim().toLowerCase();
  const shown = known.filter(
    one =>
      (!words || `${one.feature.number} ${one.title} ${one.feature.folder}`.toLowerCase().includes(words)) &&
      (!look.stage || one.stage === look.stage),
  );
  const going = shown.filter(one => one.stage !== 'done');
  const done = shown.filter(one => one.stage === 'done');
  const groups = (list: Known[]): VNode[] => {
    const by = new Map<string, Known[]>();
    for (const one of list) {
      by.set(one.feature.group ?? '', [...(by.get(one.feature.group ?? '') ?? []), one]);
    }
    return [...by].map(([group, ones]) => (
      <div key={group} class="sk-group">
        {group ? <h4 class="sk-group-name">{group}</h4> : ''}
        <div class="sk-cards">
          {ones.map(one => (
            <Card
              key={one.feature.folder}
              known={one}
              open={() => {
                open(one.feature.folder);
              }}
            />
          ))}
        </div>
      </div>
    ));
  };
  return (
    <div class="sk-page">
      <div class="tb sk-tools">
        <input
          class="in sk-search"
          type="search"
          placeholder="Search features"
          aria-label="Search features"
          value={look.search}
          onInput={event => {
            setLook({ search: event.currentTarget.value });
          }}
        />
        <Dropdown
          aria-label="Stage"
          value={look.stage}
          onChange={event => {
            setLook({ stage: event.currentTarget.value as Stage | '' });
          }}
        >
          <option value="">Every stage</option>
          {namesIn(STAGES).map(stage => (
            <option key={stage} value={stage}>
              {STAGES[stage]}
            </option>
          ))}
        </Dropdown>
        <label class="sk-switch">
          <input
            type="checkbox"
            checked={look.hideDone}
            onChange={event => {
              setLook({ hideDone: event.currentTarget.checked });
            }}
          />
          Hide done
        </label>
        <span class="sp" />
        <span class="sk-count" data-count>
          {shown.length === known.length
            ? counted(known.length, 'feature')
            : `${shown.length} of ${counted(known.length, 'feature')}`}
        </span>
      </div>
      {groups(going)}
      {!look.hideDone && done.length ? (
        <>
          <h3 class="sk-sub" data-done>
            Done
          </h3>
          {groups(done)}
        </>
      ) : (
        ''
      )}
    </div>
  );
}
