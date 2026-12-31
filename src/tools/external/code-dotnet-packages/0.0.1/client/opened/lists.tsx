/* The packages that are installed, and those that can be. */
import type { VNode, ComponentChildren } from 'preact';
import { usePicture, type NetPackagesView, type PackageRow, type Section, countSaid } from '../opened';
import { ico } from '../../../../../ide/ide-symbols/0.0.1/client/public';
import { InfinitySpark } from '../../../../../../core/client/portal/tool/kit';
import { severityOf } from '../../format/nuget';

/* the picture of a package, or the box where it has none */
export const Picture = ({ address }: { address: string | undefined }): VNode => {
  const picture = usePicture(address);
  return (
    <span class="np-icon">
      {picture.shows ? <img src={address} alt="" loading="lazy" onError={picture.failed} /> : ico('cube', 'c-blue')}
    </span>
  );
};

/* a button that shows its icon alone, and says what it does */
export const Tool = ({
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

export const Bar = ({ p }: { p: NetPackagesView }): VNode => (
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
      <p class="cd-none np-pad">{none}</p>
    ) : null}
  </section>
);

export const Installed = ({ p }: { p: NetPackagesView }): VNode => (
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

export const Discover = ({ p }: { p: NetPackagesView }): VNode => (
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
      <p class="cd-none np-pad">Searching nuget.org</p>
    ) : p.found.length ? (
      p.found.length < p.foundTotal ? (
        <button type="button" class="btn np-more" onClick={p.more}>
          Show more
        </button>
      ) : null
    ) : (
      <p class="cd-none np-pad">No package of nuget.org matches.</p>
    )}
  </section>
);
