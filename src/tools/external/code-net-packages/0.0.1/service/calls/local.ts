/* What the last restore of a project wrote of its packages, read from its obj/project.assets.json: for each target
   framework every package that was resolved and what each needs. The packages the project does not reference itself were
   brought along because another needs them; Rider lists those as implicitly installed. */
import type { BroughtPackage } from '../../format/nuget';

interface Assets {
  readonly targets?: Readonly<
    Record<
      string,
      Readonly<
        Record<string, { readonly type?: string; readonly dependencies?: Readonly<Record<string, string>> } | undefined>
      >
    >
  >;
  readonly project?: {
    readonly frameworks?: Readonly<Record<string, { readonly dependencies?: Readonly<Record<string, unknown>> }>>;
  };
}

/** The packages a restore brought along, by their ids; none where the text is no such file. */
export function broughtIn(text: string): BroughtPackage[] {
  let assets: Assets;
  try {
    assets = JSON.parse(text) as Assets;
  } catch {
    return [];
  }
  const own = new Set(
    Object.values(assets.project?.frameworks ?? {}).flatMap(one =>
      Object.keys(one.dependencies ?? {}).map(id => id.toLowerCase()),
    ),
  );
  const found = new Map<string, { id: string; version: string; requiredBy: Set<string> }>();
  for (const target of Object.values(assets.targets ?? {})) {
    const needing = new Map<string, Set<string>>();
    for (const [key, one] of Object.entries(target)) {
      for (const needed of Object.keys(one?.dependencies ?? {})) {
        const by = needing.get(needed.toLowerCase()) ?? new Set<string>();
        by.add(key.split('/')[0] ?? key);
        needing.set(needed.toLowerCase(), by);
      }
    }
    for (const [key, one] of Object.entries(target)) {
      const [id = '', version = ''] = key.split('/');
      if (one?.type !== 'package' || own.has(id.toLowerCase())) {
        continue;
      }
      const was = found.get(key.toLowerCase()) ?? { id, version, requiredBy: new Set<string>() };
      for (const by of needing.get(id.toLowerCase()) ?? []) {
        was.requiredBy.add(by);
      }
      found.set(key.toLowerCase(), was);
    }
  }
  return [...found.values()]
    .map(one => ({
      id: one.id,
      version: one.version,
      requiredBy: [...one.requiredBy].sort((a, b) => a.localeCompare(b)),
    }))
    .sort((a, b) => a.id.localeCompare(b.id));
}
