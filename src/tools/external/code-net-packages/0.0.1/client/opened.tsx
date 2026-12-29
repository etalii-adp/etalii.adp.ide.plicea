/* What the .NET package management looks like, after Rider's NuGet window: the bar of its
   commands down the left, the list (its search, its scope and Prerelease, Installed and Discover, and the sections of
   the installed packages, each folded by its head) and the details of the package that is chosen beside or below it.
   Everything this draws is worked out in opened.ts (useNetPackages). */
import type { VNode } from 'preact';
import { Dropdown, Sash, Tab, TabStrip } from '../../../../../core/client/portal/tool/kit';
import { LISTS, useNetPackages, viewWith, type NetPackagesShown, type NetPackagesView } from './opened';
import { Bar, Discover, Installed } from './opened/lists.tsx';
import { Notices, Details } from './opened/details.tsx';

const PackagesPage = ({ p }: { p: NetPackagesView }): VNode => (
  <div class="np-page">
    <Bar p={p} />
    <div class={'np-panes' + (p.below ? ' np-below' : '')} style={p.sized}>
      <div class="np-list">
        <div class="np-filter">
          <input
            class="in np-find"
            type="search"
            aria-label="Search packages"
            placeholder={p.list === 'Discover' ? 'Search nuget.org' : 'Search packages'}
            value={p.find}
            onInput={event => {
              p.setFind(event.currentTarget.value);
            }}
          />
          <Dropdown
            class="np-scope"
            aria-label="Scope"
            title="The projects whose packages are listed"
            value={p.scope}
            onChange={event => {
              p.chooseScope(event.currentTarget.value);
            }}
          >
            {p.scopes.map(one => (
              <option key={one.id} value={one.id}>
                {one.label}
              </option>
            ))}
          </Dropdown>
          <label class="np-early">
            <input type="checkbox" checked={p.prerelease} onChange={p.togglePrerelease} />
            Prerelease
          </label>
          <span class="cd-doing" aria-live="polite">
            {p.runs.doing === 'restore' ? 'Restoring' : p.looking ? 'Asking nuget.org' : ''}
          </span>
        </div>
        <TabStrip label="Which packages">
          {LISTS.map(list => (
            <Tab
              key={list}
              on={p.list === list}
              choose={() => {
                p.chooseList(list);
              }}
            >
              {list}
              {list === 'Installed' ? <span class="tab-count">{p.total}</span> : null}
            </Tab>
          ))}
        </TabStrip>
        <div class="scroll np-scroll">
          <Notices p={p} />
          {p.list === 'Discover' ? <Discover p={p} /> : <Installed p={p} />}
        </div>
      </div>
      <Sash id="np-sash" row={p.below} grab={p.resize} />
      <Details p={p} />
    </div>
  </div>
);

export const NetPackages = (props: NetPackagesShown): VNode => {
  const p = useNetPackages(props);
  if (!p.ready) {
    return <div class="tool cd net"></div>;
  }
  return (
    <div class="tool net np">
      {p.unreadable ? (
        <p class="cd-none np-pad">{p.unreadable} Open it as text to put it right.</p>
      ) : (
        <PackagesPage p={p} />
      )}
    </div>
  );
};

/* the tool, drawn with this template */
export const view = viewWith({ NetPackages });
