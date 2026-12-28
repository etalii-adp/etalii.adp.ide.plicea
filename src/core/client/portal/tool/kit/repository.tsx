/* What the set-up of a remote looks like (spec 106), in the New Project wizard and in Manage Remotes alike. */
import type { VNode } from 'preact';
import { ico } from '../../symbols';
import { LOGOS } from './pictures/logos';
import { type RemoteSetup, FIELDS, useRepository, useKeptRemotes } from './repository';
import { present } from '../../../../platform/present';

/* Where the project's repository goes (spec 106): a hosting service with what its address needs, another address, or
   not now. The address that is written is shown and can be changed; a service's page for a new repository opens in a
   new tab, with the name to type there where its address takes none. */
export const Repository = (props: {
  setup: RemoteSetup;
  /* whether "Not now" is offered */
  notNow: boolean;
  /* says that the set-up changed, so that it is drawn again; with the selector of what to keep the focus on */
  changed: (focus?: string) => void;
}): VNode => {
  const { service, choice, fields, address, newPage, nameToType, refused, choose, field, typedAddress, choices } =
    useRepository(props);

  return (
    <>
      <div class="rs-hosts" role="radiogroup" aria-label="Where the repository goes">
        {choices.map(one => (
          <button
            type="button"
            class={'rs-host' + (one.id === choice ? ' on' : '')}
            role="radio"
            aria-checked={one.id === choice ? 'true' : 'false'}
            data-host={one.id}
            onClick={() => {
              choose(one.id);
            }}
          >
            {'warn' in one ? (
              ico('warning', 'c-yellow')
            ) : LOGOS[one.id] ? (
              <svg class="i rs-logo" viewBox={present(LOGOS[one.id], 'LOGOS[one.id]').viewBox} aria-hidden="true">
                <path
                  fill={present(LOGOS[one.id], 'LOGOS[one.id]').colour}
                  d={present(LOGOS[one.id], 'LOGOS[one.id]').path}
                />
              </svg>
            ) : (
              ico('globe', 'c-muted')
            )}
            <span class="rs-hostt">
              <b>{one.label}</b>
              <small>{one.about}</small>
            </span>
          </button>
        ))}
      </div>
      {choice === 'none' ? (
        ''
      ) : (
        <div class="rs-form">
          {(service?.asks ?? []).map(name => (
            <>
              <label htmlFor={`wz-f-${name}`}>{FIELDS[name] ?? name}</label>
              <input
                class="in mono"
                id={`wz-f-${name}`}
                autocomplete="off"
                spellcheck={false}
                value={fields[name] ?? ''}
                onInput={event => {
                  field(name, event.currentTarget.value);
                }}
              />
            </>
          ))}
          <label htmlFor="wz-remote">Address</label>
          <input
            class="in mono"
            id="wz-remote"
            autocomplete="off"
            spellcheck={false}
            value={address}
            placeholder="https://example.org/team/repository.git"
            aria-invalid={refused ? 'true' : undefined}
            aria-describedby={refused ? 'wz-rerr' : undefined}
            onInput={event => {
              typedAddress(event.currentTarget.value);
            }}
          />
          <p class="rs-err" id="wz-rerr" role="alert" hidden={!refused}>
            {refused}
          </p>
          {service ? (
            <p class="rs-new">
              <a href={newPage} target="_blank" rel="noopener noreferrer" data-new-repository="">
                {`Create the repository on ${service.name}`}
              </a>
              {nameToType ? ` and name it ${nameToType}` : ''}
              {'. Its address goes in as origin; the first push sends the branch there.'}
            </p>
          ) : (
            ''
          )}
        </div>
      )}
    </>
  );
};

/* The repository a new project is made in where it is one that goes somewhere already (spec 106, FR-003): which one,
   and the remote its commits go to; nothing is asked, and no second origin is added. */
export const KeptRemotes = (props: {
  folder: string;
  remotes: ReadonlyArray<{ name: string; address: string }>;
}): VNode => {
  const { used, folder, remotes } = useKeptRemotes(props);

  return (
    <div class="rs-kept" id="wz-kept">
      <p>
        This project is made in the repository at <code>{folder}</code>, which already goes somewhere. It keeps the
        remotes it has, and its commits go to <b data-used-remote="">{used.name}</b> once they are pushed.
      </p>
      <ul class="rs-kept-list">
        {remotes.map(remote => (
          <li key={remote.name} data-kept-remote={remote.name}>
            {ico('branch', 'c-muted')}
            <b>{remote.name}</b>
            <span>{remote.address}</span>
          </li>
        ))}
      </ul>
    </div>
  );
};
