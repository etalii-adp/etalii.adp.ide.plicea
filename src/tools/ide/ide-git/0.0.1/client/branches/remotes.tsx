/* What Manage Remotes shows (spec 106): the remotes of the project's repository, each with its address and the
   branches that follow it; and, one at a time, the set-up of a new remote, the change of one, and what removing one
   leaves. Enter does what the part that is open does, and never closes the dialog. */
import type { VNode } from 'preact';
import type { RemoteSetup } from '../../../../../../core/client/portal/tool/kit';
import {
  type GitRemote,
  type HostingServiceInfo,
  Tab,
  TabStrip,
  Repository,
} from '../../../../../../core/client/portal/tool/kit';
import { ico } from '../../../../ide-symbols/0.0.1/client/public';
import { useDefineRemote, useManageRemotes } from './remotes-shared';

export const ManageRemotes = (props: {
  /* the remotes of a repository of the project, by its root: empty for the project's own */
  remotes: (root: string) => readonly GitRemote[];
  /* the repositories of the project where it has linked ones, each marked where it goes nowhere (FR-010) */
  repositories?: ReadonlyArray<{ id: string; name: string; nowhere: boolean }>;
  /* the repository shown first */
  root?: string;
  /* why the remotes of a repository are not changed here: a linked one is read, and nothing of it is changed */
  linkedWhy?: (root: string) => string;
  services: readonly HostingServiceInfo[];
  projectName: () => string;
  /* the set-up of a new remote is open to start with */
  adding: boolean;
  /* the remotes are shown and nothing of them is changed */
  readOnly?: boolean;
  add: (name: string, address: string, root: string) => Promise<boolean>;
  rename: (from: string, to: string, root: string) => Promise<boolean>;
  setAddress: (name: string, address: string, root: string) => Promise<boolean>;
  remove: (name: string, root: string) => Promise<boolean>;
}): VNode => {
  const {
    repositories,
    readOnly,
    newSetup,
    root,
    setRoot,
    why,
    fixed,
    part,
    setPart,
    redraw,
    name,
    setName,
    address,
    setTyped,
    busy,
    list,
    toList,
    confirm,
    keys,
  } = useManageRemotes(props);

  const buttons = (label: string): VNode => (
    <div class="rm-acts">
      <button type="button" class="btn" id="rm-back" onClick={toList}>
        Back
      </button>
      <button type="button" class="btn pri" id="rm-ok" disabled={busy} onClick={confirm}>
        {label}
      </button>
    </div>
  );

  if (part.is === 'add') {
    return (
      <div class="rm-manage" role="presentation" onKeyDown={keys}>
        <p class="dlg-hint">A remote keeps the commits somewhere else than here. Nothing is sent until you push.</p>
        <div class="rs-form rm-name">
          <label htmlFor="rm-n">Name</label>
          <input
            class="in mono"
            id="rm-n"
            value={name}
            autocomplete="off"
            spellcheck={false}
            onInput={event => {
              setName(event.currentTarget.value);
            }}
          />
        </div>
        <Repository
          setup={part.setup}
          notNow={false}
          changed={() => {
            redraw(n => n + 1);
          }}
        />
        {buttons('Add')}
      </div>
    );
  }
  if (part.is === 'edit') {
    return (
      <div class="rm-manage" role="presentation" onKeyDown={keys}>
        <div class="rs-form rm-name">
          <label htmlFor="rm-n">Name</label>
          <input
            class="in mono"
            id="rm-n"
            value={name}
            autocomplete="off"
            spellcheck={false}
            onInput={event => {
              setName(event.currentTarget.value);
            }}
          />
          <label htmlFor="rm-a">Address</label>
          <input
            class="in mono"
            id="rm-a"
            value={address}
            autocomplete="off"
            spellcheck={false}
            onInput={event => {
              setTyped(event.currentTarget.value);
            }}
          />
        </div>
        <p class="dlg-hint">Leave a password or a token out of the address: git asks for it when it pushes.</p>
        {buttons('Save')}
      </div>
    );
  }
  if (part.is === 'remove') {
    const following = part.remote.followedBy;
    return (
      <div class="rm-manage">
        <p id="rm-leaves">
          {following.length
            ? `${following.length === 1 ? 'The branch' : 'The branches'} ${following.join(', ')} ${following.length === 1 ? 'follows' : 'follow'} ${part.remote.name}; once it is removed, ${following.length === 1 ? 'it follows' : 'they follow'} nothing.`
            : `No branch follows ${part.remote.name}.`}{' '}
          Its branches as fetched are removed with it; nothing is removed where it is.
        </p>
        {buttons('Remove')}
      </div>
    );
  }
  return (
    <div class="rm-manage">
      {repositories.length > 1 ? (
        <TabStrip label="Repository" class="rm-roots">
          {repositories.map(one => (
            <Tab
              key={one.id}
              on={one.id === root}
              data-root={one.id}
              title={one.nowhere ? `${one.name} has no remote` : one.name}
              choose={() => {
                setRoot(one.id);
              }}
            >
              {one.nowhere ? ico('warning', 'c-yellow') : ''}
              {one.name}
            </Tab>
          ))}
        </TabStrip>
      ) : (
        ''
      )}
      {list.length ? (
        <table class="rm-list">
          <tbody>
            {list.map(remote => (
              <tr data-remote={remote.name}>
                <td class="mono">{remote.name}</td>
                <td class="mono rm-addr" title={remote.address}>
                  {remote.address}
                  {remote.pushAddress && remote.pushAddress !== remote.address ? (
                    <small>{`push: ${remote.pushAddress}`}</small>
                  ) : (
                    ''
                  )}
                </td>
                <td class="rm-row" hidden={fixed}>
                  <button
                    type="button"
                    class="btn"
                    data-edit=""
                    onClick={() => {
                      setName(remote.name);
                      setTyped(remote.address);
                      setPart({ is: 'edit', remote });
                    }}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    class="btn"
                    data-remove=""
                    onClick={() => {
                      setPart({ is: 'remove', remote });
                    }}
                  >
                    Remove
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p class="dlg-hint" id="rm-none">
          This repository has no remote yet.
        </p>
      )}
      {why ? (
        <p class="dlg-hint" id="rm-linked">
          {why}
        </p>
      ) : readOnly ? (
        <p class="dlg-hint" id="rm-read-only">
          This copy of the examples keeps the repository it comes from, and sends nothing there.
        </p>
      ) : (
        ''
      )}
      <div class="rm-acts" hidden={fixed}>
        <button
          type="button"
          class="btn"
          id="rm-add"
          onClick={() => {
            setName(list.some(remote => remote.name === 'origin') ? '' : 'origin');
            setPart({ is: 'add', setup: newSetup() });
          }}
        >
          Add Remote
        </button>
      </div>
    </div>
  );
};

/* What the push dialog asks of a repository that has no remote (FR-015): the remote's name and where it goes, with
   the quick set-up of the wizard. The push defines it, and the branch then follows it. */
export const DefineRemote = (props: { setup: RemoteSetup; name: string; refused?: string }): VNode => {
  const { redraw, setup, name } = useDefineRemote(props);

  return (
    <div class="rm-define" id="push-define">
      <p class="dlg-hint">This repository has no remote yet. Define one: the push sends the branch there.</p>
      <div class="rs-form rm-name">
        <label htmlFor="rm-n">Name</label>
        <input class="in mono" id="rm-n" value={name} autocomplete="off" spellcheck={false} />
      </div>
      <Repository
        setup={setup}
        notNow={false}
        changed={() => {
          redraw(n => n + 1);
        }}
      />
      <p class="dlg-no" role="alert" hidden={!props.refused}>
        {props.refused}
      </p>
    </div>
  );
};

/* What the online version's push asks of a visitor (spec 106, FR-020): a token of the hosting service, with the service's
   page that makes one, and whether this browser remembers it. One left empty is the one this browser remembers. */
export const TokenAsk = ({ service }: { service: HostingServiceInfo | undefined }): VNode => (
  <div class="rs-form rm-token" id="push-credential">
    <label htmlFor="push-token">Token</label>
    <input class="in mono" id="push-token" type="password" autocomplete="off" spellcheck={false} />
    <p class="dlg-hint rm-hint">
      {`A token of ${service?.name ?? 'the hosting service'} that may push to the repository. It goes there through Plicea's relay and nowhere else. Leave it empty to use the one this browser remembers.`}
      {service && !/\{\w+\}/.test(service.tokenPage) ? (
        <>
          {' '}
          <a href={service.tokenPage} target="_blank" rel="noopener noreferrer" data-token-page="">
            {`Make a token at ${service.name}`}
          </a>
        </>
      ) : (
        ''
      )}
    </p>
    <label class="cm-opt rm-remember">
      <input type="checkbox" id="push-remember" />
      Remember in this browser
    </label>
  </div>
);
