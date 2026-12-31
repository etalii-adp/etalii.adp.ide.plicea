/* What is known of the chosen package, and where it is used. */
import type { NetPackagesView, Chosen } from '../opened';
import type { VNode } from 'preact';
import { frameworkSaid, rangeSaid, severityOf } from '../../format/nuget';
import { Note } from '../../../../../libraries/library-code-designer/0.0.1/client/public';
import { ico } from '../../../../../ide/ide-symbols/0.0.1/client/public';
import { Tool, Picture } from './lists.tsx';
import { Dropdown } from '../../../../../../core/client/portal/tool/kit';

/* what a person should do before the versions of the file hold, each with the button that does it */
export const Notices = ({ p }: { p: NetPackagesView }): VNode => (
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
          <Note>It says none.</Note>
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
      <Note>No .NET project is at or below the folder of this file yet: add one in the Explorer.</Note>
    )}
  </div>
);

export const Details = ({ p }: { p: NetPackagesView }): VNode => {
  const c = p.chosen;
  if (!c) {
    return (
      <div class="np-details">
        <Note>Choose a package to see its versions, its dependencies and the projects that use it.</Note>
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
          <Dropdown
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
          </Dropdown>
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
