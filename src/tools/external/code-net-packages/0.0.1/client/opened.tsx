/* What the .NET Package Management looks like, after Rider's NuGet window: the tabs Packages and Log, the bar of its
   commands down the left, the list (its search, its scope and Prerelease, Installed and Discover, and the sections of
   the installed packages, each folded by its head) and the details of the package that is chosen beside or below it.
   Everything this draws is worked out in opened.ts (useNetPackages). */
import type { ComponentChildren, VNode } from 'preact';
import { InfinitySpark, Sash, Tab, TabStrip } from '../../../../../core/client/common/tool/kit';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import { OutputPane } from '../../../../libraries/library-dotnet/0.0.1/client/public';
import { frameworkSaid, rangeSaid, severityOf } from '../model/nuget';
import {
  countSaid,
  LISTS,
  PAGES,
  useNetPackages,
  usePicture,
  viewWith,
  type Chosen,
  type NetPackagesShown,
  type NetPackagesView,
  type PackageRow,
  type Section,
} from './opened';

/* the picture of a package, or the box where it has none */
const Picture = ({ address }: { address: string | undefined }): VNode => {
  const picture = usePicture(address);
  return (
    <span class="np-icon">
      {picture.shows ? <img src={address} alt="" loading="lazy" onError={picture.failed} /> : ico('cube', 'c-blue')}
    </span>
  );
};

/* a button that shows its icon alone, and says what it does */
const Tool = ({
  icon,
  says,
  off,
  on,
  works,
  act,
}: {
  icon: string;
  says: string;
  off?: boolean;
  on?: boolean;
  /* whether it is at work, which the infinity spark shows in the place of its icon */
  works?: boolean;
  act: () => void;
}): VNode => (
  <button
    type="button"
    class={'ib' + (on ? ' on' : '')}
    title={says}
    aria-label={says}
    aria-pressed={on}
    disabled={off}
    onClick={act}
  >
    {works ? <InfinitySpark size={18} /> : ico(icon)}
  </button>
);

const Bar = ({ p }: { p: NetPackagesView }): VNode => (
  <div class="np-tools" role="toolbar" aria-label="NuGet" aria-orientation="vertical">
    <Tool icon="download" says="Restore" off={p.runs.doing !== null} act={p.restore} />
    <Tool icon="reload" says="Refresh" off={p.looking} works={p.looking} act={p.refresh} />
    <Tool
      icon={p.below ? 'place-right-bottom' : 'place-bottom-right'}
      says={p.below ? 'Show the details at the right' : 'Show the details below'}
      act={p.togglePlace}
    />
    <Tool icon="up" says="Update all packages" off={p.locked || !p.updates.length} act={p.updateAll} />
    <Tool
      icon="menu"
      says={p.byName ? 'Sorted by name: show what needs attention first' : 'What needs attention first: sort by name'}
      on={p.byName}
      act={p.toggleSort}
    />
  </div>
);

const Row = ({ p, row, section }: { p: NetPackagesView; row: PackageRow; section: Section }): VNode => (
  <div class={'np-row' + (p.picked.toLowerCase() === row.name.toLowerCase() ? ' on' : '')} role="listitem">
    {section === 'update' ? (
      <input
        type="checkbox"
        aria-label={`Update ${row.name}`}
        checked={p.isTicked(row.name)}
        disabled={p.locked}
        onChange={() => {
          p.tick(row.name);
        }}
      />
    ) : null}
    <button
      type="button"
      class="np-pick"
      title={row.title}
      aria-current={p.picked.toLowerCase() === row.name.toLowerCase()}
      onClick={() => {
        p.pick(row.name);
      }}
    >
      <Picture address={row.icon} />
      <span class="np-name">{row.name}</span>
      <span class="np-version">{section === 'implicit' ? `(${row.version})` : row.version}</span>
      <span class="np-source">{row.elsewhere ? 'not on nuget.org' : 'nuget.org'}</span>
      {row.vulnerable === undefined ? null : (
        <span class="np-mark" title={`A known vulnerability of ${severityOf(row.vulnerable)} severity`}>
          {ico('warning', row.vulnerable > 1 ? 'c-red' : 'c-yellow')}
        </span>
      )}
      {row.deprecated ? <span class="np-old">deprecated</span> : null}
      {row.newer ? <span class="np-newer">{row.newer}</span> : null}
    </button>
  </div>
);

/* a section of the installed packages: its head, which folds it, and its packages */
const Packages = ({
  p,
  section,
  title,
  rows,
  none,
  children,
}: {
  p: NetPackagesView;
  section: Section;
  title: string;
  rows: readonly PackageRow[];
  none?: string;
  children?: ComponentChildren;
}): VNode => (
  <section class="np-section">
    <div class="np-head">
      {children}
      <button
        type="button"
        class="np-fold"
        aria-expanded={!p.isFolded(section)}
        onClick={() => {
          p.toggleFold(section);
        }}
      >
        <span>
          {title} in {p.scopeName}: {rows.length}
        </span>
        {ico('chev', p.isFolded(section) ? 'np-turn' : 'np-turn np-open')}
      </button>
    </div>
    {p.isFolded(section) ? null : rows.length ? (
      <div role="list" aria-label={title}>
        {rows.map(row => (
          <Row key={row.name + row.version} p={p} row={row} section={section} />
        ))}
      </div>
    ) : none ? (
      <p class="net-none np-pad">{none}</p>
    ) : null}
  </section>
);

const Installed = ({ p }: { p: NetPackagesView }): VNode => (
  <>
    {p.updates.length ? (
      <Packages p={p} section="update" title="Packages to Update" rows={p.updates}>
        <input
          type="checkbox"
          aria-label="Choose every package to update"
          checked={p.ticked === p.updates.length}
          disabled={p.locked}
          onChange={p.tickAll}
        />
        <button type="button" class="btn np-update" disabled={p.locked || !p.ticked} onClick={p.updateTicked}>
          Update
        </button>
      </Packages>
    ) : null}
    <Packages
      p={p}
      section="installed"
      title="Installed Packages"
      rows={p.installed}
      none={
        p.total
          ? 'No package matches.'
          : 'No packages yet: find one under Discover, then press the plus beside a project to add it there.'
      }
    />
    <Packages
      p={p}
      section="implicit"
      title="Implicitly Installed Packages"
      rows={p.implicit}
      none={
        p.restored ? 'No package brought another along.' : 'Restore the packages to see which others they bring along.'
      }
    />
  </>
);

const Discover = ({ p }: { p: NetPackagesView }): VNode => (
  <section class="np-section">
    <div role="list" aria-label="Packages of nuget.org">
      {p.found.map(one => (
        <div
          key={one.id}
          class={'np-row' + (p.picked.toLowerCase() === one.id.toLowerCase() ? ' on' : '')}
          role="listitem"
        >
          <button
            type="button"
            class="np-pick"
            title={one.description}
            aria-current={p.picked.toLowerCase() === one.id.toLowerCase()}
            onClick={() => {
              p.pick(one.id);
            }}
          >
            <Picture address={one.icon} />
            <span class="np-name">{one.id}</span>
            {p.isInstalled(one.id) ? (
              <span class="np-mark" title="Installed">
                {ico('check', 'c-green')}
              </span>
            ) : null}
            <span class="np-source">
              {one.authors}, {countSaid(one.downloads)} downloads
            </span>
            <span class="np-newer">{one.version}</span>
          </button>
        </div>
      ))}
    </div>
    {p.offline ? null : p.searching ? (
      <p class="net-none np-pad">Searching nuget.org</p>
    ) : p.found.length ? (
      p.found.length < p.foundTotal ? (
        <button type="button" class="btn np-more" onClick={p.more}>
          Show more
        </button>
      ) : null
    ) : (
      <p class="net-none np-pad">No package of nuget.org matches.</p>
    )}
  </section>
);

/* what a person should do before the versions of the file hold, each with the button that does it */
const Notices = ({ p }: { p: NetPackagesView }): VNode => (
  <>
    {p.off ? (
      <div class="np-notice">
        <span>
          Central package management is not turned on in this file: unless a Directory.Build.props does so, its versions
          hold for no project.
        </span>
        <button type="button" class="btn" disabled={p.locked} onClick={p.turnOn}>
          Turn On
        </button>
      </div>
    ) : null}
    {p.own.packages ? (
      <div class="np-notice">
        <span>
          {p.own.projects} project{p.own.projects === 1 ? ' says' : 's say'} the version of {p.own.packages} package
          {p.own.packages === 1 ? '' : 's'} itself, which cannot be restored beside this file.
        </span>
        <button
          type="button"
          class="btn"
          title="Says those versions in this file, the highest where they differ, and takes them out of the projects"
          disabled={p.locked}
          onClick={p.moveHere}
        >
          Move Versions Here
        </button>
      </div>
    ) : null}
    {p.offline ? <div class="np-notice">{p.offline}</div> : null}
  </>
);

const Link = ({ to, says }: { to: string; says: string }): VNode => (
  <a class="lnk" href={to} target="_blank" rel="noopener noreferrer">
    {says}
  </a>
);

const About = ({ c }: { c: Chosen }): VNode | null =>
  c.details ? (
    <>
      <details class="np-part" open>
        <summary>Info</summary>
        <p class="np-said">{c.details.description}</p>
        <dl class="np-facts">
          <dt>Authors</dt>
          <dd>{c.details.authors}</dd>
          {c.details.published ? (
            <>
              <dt>Published</dt>
              <dd>{c.details.published.slice(0, 10)}</dd>
            </>
          ) : null}
          {c.details.license || c.details.licenseUrl ? (
            <>
              <dt>License</dt>
              <dd>
                {c.details.licenseUrl ? (
                  <Link to={c.details.licenseUrl} says={c.details.license || 'Read the license'} />
                ) : (
                  c.details.license
                )}
              </dd>
            </>
          ) : null}
          <dt>Links</dt>
          <dd>
            <Link to={`https://www.nuget.org/packages/${c.details.id}/${c.details.version}`} says="nuget.org" />
            {c.details.projectUrl ? <Link to={c.details.projectUrl} says="Project" /> : null}
          </dd>
        </dl>
      </details>
      <details class="np-part" open>
        <summary>Frameworks and Dependencies</summary>
        {c.details.frameworks.length ? (
          c.details.frameworks.map(one => (
            <div key={one.framework} class="np-framework">
              <div>{frameworkSaid(one.framework)}</div>
              {one.dependencies.length ? (
                one.dependencies.map(need => (
                  <div key={need.id} class="np-need">
                    {need.id} <span class="np-source">{rangeSaid(need.range)}</span>
                  </div>
                ))
              ) : (
                <div class="np-need np-source">No dependencies</div>
              )}
            </div>
          ))
        ) : (
          <p class="net-none">It says none.</p>
        )}
      </details>
    </>
  ) : null;

const Uses = ({ p, c }: { p: NetPackagesView; c: Chosen }): VNode => (
  <div class="np-uses" role="list" aria-label="Projects">
    {c.uses.map(use => {
      const { project } = use;
      const { name } = project.item;
      return (
        <div key={project.item.id} class="np-use" role="listitem">
          {ico('code', 'c-green')}
          <button
            type="button"
            class="lnk np-project"
            title={project.address}
            onClick={() => {
              p.openProject(project);
            }}
          >
            {name}
          </button>
          <span class="np-version" title={use.own ? 'A version of its own' : undefined}>
            {use.version ?? ''}
            {use.own ? ' (its own)' : ''}
          </span>
          {c.central?.global ? null : use.version === undefined ? (
            <Tool
              icon="plus"
              says={`Add ${c.name} to ${name}`}
              off={p.locked || !!project.locked || !project.read || !c.version}
              act={() => {
                p.install(project);
              }}
            />
          ) : (
            <Tool
              icon="trash"
              says={`Remove ${c.name} from ${name}`}
              off={p.locked || !!project.locked}
              act={() => {
                p.uninstall(project);
              }}
            />
          )}
        </div>
      );
    })}
    {c.uses.length ? null : (
      <p class="net-none">No .NET project is at or below the folder of this file yet: add one in the Explorer.</p>
    )}
  </div>
);

const Details = ({ p }: { p: NetPackagesView }): VNode => {
  const c = p.chosen;
  if (!c) {
    return (
      <div class="np-details">
        <p class="net-none">Choose a package to see its versions, its dependencies and the projects that use it.</p>
      </div>
    );
  }
  const used = c.uses.filter(one => one.version !== undefined).length;
  return (
    <div class="np-details" aria-label={c.name}>
      <h3 class="np-title">
        <Picture address={c.details?.icon ?? c.brief?.icon} />
        {c.name}
        {c.central ? <span title="Installed">{ico('check', 'c-green')}</span> : null}
      </h3>
      <div class="np-choose">
        <label>
          Version
          <select
            class="in"
            value={c.version}
            disabled={!c.versions.length}
            onChange={event => {
              p.chooseVersion(event.currentTarget.value);
            }}
          >
            {c.versions.map(one => (
              <option key={one.version} value={one.version}>
                {one.version}
                {one.version === c.central?.version ? ' (installed)' : ''}
                {one.vulnerable === undefined ? '' : ' (vulnerable)'}
                {one.deprecated ? ' (deprecated)' : ''}
              </option>
            ))}
          </select>
        </label>
        <span class="np-source">nuget.org</span>
        {c.central ? (
          <>
            <Tool
              icon={c.change === 'Downgrade' ? 'down' : 'up'}
              says={
                c.change
                  ? `${c.change} to ${c.version}${c.family.length ? `, with ${c.family.join(', ')}` : ''}`
                  : 'Choose another version to change to it'
              }
              off={p.locked || !c.change}
              act={p.change}
            />
            <Tool
              icon="trash"
              says={
                used && !c.central.global
                  ? `Remove it here and from the ${used} project${used === 1 ? '' : 's'} that use it`
                  : 'Remove it here'
              }
              off={p.locked || !!c.central.condition}
              act={p.remove}
            />
          </>
        ) : (
          <Tool icon="plus" says="Add its version to this file" off={p.locked || !c.version} act={p.add} />
        )}
      </div>
      {c.central?.condition ? <p class="np-said">Its version holds where {c.central.condition}.</p> : null}
      {c.central?.global ? <p class="np-said">Every project gets it (GlobalPackageReference).</p> : null}
      {c.requiredBy.length ? <p class="np-said">Brought along by {c.requiredBy.join(', ')}.</p> : null}
      {c.details?.vulnerabilities.map(one => (
        <p key={one.url} class="np-alert">
          {ico('warning', one.severity > 1 ? 'c-red' : 'c-yellow')} {c.version} has a known vulnerability of{' '}
          {severityOf(one.severity)} severity. {one.url ? <Link to={one.url} says="Read the advisory" /> : null}
        </p>
      ))}
      {c.details?.deprecation ? (
        <p class="np-alert">
          {ico('warning', 'c-yellow')} {c.details.deprecation}
        </p>
      ) : null}
      <About c={c} />
      <Uses p={p} c={c} />
    </div>
  );
};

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
          <select
            class="in np-scope"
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
          </select>
          <label class="np-early">
            <input type="checkbox" checked={p.prerelease} onChange={p.togglePrerelease} />
            Prerelease
          </label>
          <span class="net-doing" aria-live="polite">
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
    return <div class="tool net"></div>;
  }
  return (
    <div class="tool net np">
      <TabStrip label="NuGet">
        {PAGES.map(page => (
          <Tab
            key={page}
            on={p.page === page}
            choose={() => {
              p.choosePage(page);
            }}
          >
            {page}
          </Tab>
        ))}
      </TabStrip>
      {p.unreadable ? (
        <p class="net-none np-pad">{p.unreadable} Open it as text to put it right.</p>
      ) : p.page === 'Log' ? (
        <OutputPane lines={p.runs.output} clear={p.runs.clear} title="Log" none="Nothing was restored yet." />
      ) : (
        <PackagesPage p={p} />
      )}
    </div>
  );
};

/* the tool, drawn with this template */
export const view = viewWith({ NetPackages });
