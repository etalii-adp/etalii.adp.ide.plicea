/* Where a repository goes (spec 106): the set-up of a remote that the New Project wizard and Manage Remotes share. A
   hosting service with what its address needs, another address, or (in the wizard) not now; the address the choice
   makes, which can be typed over; and why it cannot be written, where it cannot. */
import { addressRefusal, filled, hostOf, repositoryName } from '../../../../storage/remotes';
import type { HostingServiceInfo } from '../../../contract/types';
import { nth } from '../../../../platform/present';

/* What a person sets up of a remote repository in a dialog: its hosting service, the fields of its address, and the
   address as typed. */
export class RemoteSetup {
  /* a hosting service's id, other, or none */
  host: string;
  /* what each field of the service's address was typed as */
  readonly fields: Record<string, string> = {};
  /* the address as it was typed, in place of the one the service's pattern makes */
  typed: string | null = null;
  /* why the address cannot be written, once that was asked */
  refused = '';

  readonly services: readonly HostingServiceInfo[];
  /* the name of the project, which the repository is named after until another name is typed */
  private readonly projectName: () => string;
  /* whether the page visits a clone of a published repository, which pushes only to the same service */
  private readonly visitsClone: () => boolean;

  constructor(
    services: readonly HostingServiceInfo[],
    projectName: () => string,
    host = 'none',
    visitsClone: () => boolean = () => false,
  ) {
    this.services = services;
    this.projectName = projectName;
    this.visitsClone = visitsClone;

    this.host = host;
    if (host === 'other') {
      this.typed = '';
    }
  }

  service(): HostingServiceInfo | undefined {
    return this.services.find(one => one.id === this.host);
  }
  /* what the service's patterns are filled in with */
  values(): Record<string, string> {
    return { name: repositoryName(this.projectName()), ...this.fields };
  }
  /* the address the repository goes to, or nothing for not now */
  address(): string {
    if (this.host === 'none') {
      return '';
    }
    if (this.typed !== null) {
      return this.typed.trim();
    }
    const service = this.service();
    return service ? filled(service.address, this.values()) : '';
  }
  /* the service's page for a new repository, and the name to type there where the page takes none */
  newPage(): string {
    const service = this.service();
    return service ? filled(service.newPage, this.values()) : '';
  }
  nameToType(): string {
    const service = this.service();
    return service && !service.newPage.includes('{name}') ? (this.values().name ?? '') : '';
  }
  choose(host: string): void {
    this.host = host;
    this.typed = host === 'other' ? (this.typed ?? '') : null;
    this.refused = '';
  }
  field(name: string, value: string): void {
    this.fields[name] = value;
    this.refused = '';
  }
  type(value: string): void {
    this.typed = value;
    this.refused = '';
  }
  /* why the address cannot be the repository's, or nothing; what is said is kept to show */
  check(): string {
    this.refused = this.problem();
    return this.refused;
  }
  /* the same, asked without keeping what is said */
  problem(): string {
    if (this.host === 'none') {
      return '';
    }
    const address = this.address();
    if (!address) {
      return 'Enter the address of the repository, or choose Not now.';
    }
    const missing = /\{(\w+)\}/.exec(address);
    if (missing) {
      return `Fill in the ${missing[1]} of the address.`;
    }
    const refusal = addressRefusal(address);
    if (refusal) {
      return refusal;
    }
    /* the online version pushes over HTTPS to the listed hosting services only (spec 106, FR-016) */
    if (this.visitsClone() && !this.services.some(one => hostOf(one.address) === hostOf(address))) {
      return `The online version pushes over HTTPS to ${this.services.map(one => one.name).join(', ')} only.`;
    }
    return '';
  }
}

/* the label of a field a hosting service asks */
export const FIELDS: Record<string, string> = {
  owner: 'Owner',
  organization: 'Organization',
  project: 'Project',
  namespace: 'Namespace',
  workspace: 'Workspace',
  name: 'Repository',
};

/* what Repository is drawn with (useRepository) */
export interface DrawnRepository {
  service: HostingServiceInfo | undefined;
  choice: string;
  fields: Record<string, string>;
  address: string;
  newPage: string;
  nameToType: string;
  refused: string;
  choose: (id: string) => void;
  field: (name: string, value: string) => void;
  typedAddress: (value: string) => void;
  choices: Array<
    { id: string; label: string; about: string } | { id: string; label: string; about: string; warn: boolean }
  >;
}

/* what Repository shows and what its events do, worked out before it is drawn */
export function useRepository({
  setup,
  notNow,
  changed,
}: {
  setup: RemoteSetup;
  /* whether "Not now" is offered */
  notNow: boolean;
  /* says that the set-up changed, so that it is drawn again; with the selector of what to keep the focus on */
  changed: (focus?: string) => void;
}): DrawnRepository {
  const service = setup.service();
  const choice = setup.host;
  const fields = setup.values();
  const address = setup.address();
  const newPage = setup.newPage();
  const nameToType = setup.nameToType();
  const refused = setup.refused;
  const choose = (id: string): void => {
    setup.choose(id);
    changed(`[data-host="${id}"]`);
  };
  const field = (name: string, value: string): void => {
    setup.field(name, value);
    changed();
  };
  const typedAddress = (value: string): void => {
    setup.type(value);
    changed();
  };
  const choices = [
    ...setup.services.map(one => ({ id: one.id, label: one.name, about: `A repository at ${one.name}` })),
    { id: 'other', label: 'Another address', about: 'Any address git pushes to' },
    ...(notNow
      ? [{ id: 'none', label: 'Not now', about: 'Commits stay local until a remote is defined', warn: true }]
      : []),
  ];
  return { service, choice, fields, address, newPage, nameToType, refused, choose, field, typedAddress, choices };
}

/* what KeptRemotes shows and what its events do, worked out before it is drawn */
export function useKeptRemotes({
  folder,
  remotes,
}: {
  folder: string;
  remotes: ReadonlyArray<{ name: string; address: string }>;
}): {
  used: { name: string; address: string };
  folder: string;
  remotes: ReadonlyArray<{ name: string; address: string }>;
} {
  const used = remotes.find(remote => remote.name === 'origin') ?? nth(remotes, 0);
  return { used, folder, remotes };
}
