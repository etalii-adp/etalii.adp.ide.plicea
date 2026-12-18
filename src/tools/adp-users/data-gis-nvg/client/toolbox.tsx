/* What the Toolbox adds to NATO Vector Graphics data (Peter, 2026-12-14, after map.army's gallery of symbols): a plain
   point and the common units at once; a unit at each echelon, from a team to an army group (formations); and every
   symbol of the symbol set the settings say, as mil-sym-ts knows them, in folded groups by what they are: land units,
   equipment, installations, air, space, sea surface and subsurface, special operations forces, the tactical graphics of
   each kind, METOC, signals intelligence, stability operations and emergency management, or the symbol sets of APP-6D.
   The field above them finds a symbol or a tactical graphic by what it stands for. A symbol of one place is added as a
   point; a tactical graphic of several as a line or an area of as many places as it takes at least, in the middle of
   what the data has, which the map then reshapes. Each entry shows its symbol as mil-sym-ts draws it. */
import type { VNode } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { ToolboxEntry, ToolboxGroup } from '../../../../core/client/common/tool/kit';
import { symbolPicture } from '../../library-mil-sym/client/public';
import { glyphs, FORMATIONS, formationCode, catalogueOf, placedOnce, hintOf } from './toolbox';

const Glyph = ({ scheme, code }: { scheme: string; code: string }): VNode => {
  const key = `${scheme}:${code}`;
  const [svg, drew] = useState(glyphs.get(key));
  useEffect(() => {
    if (glyphs.has(key)) return void drew(glyphs.get(key));
    let gone = false;
    void symbolPicture(scheme, code, {}, 18).then(
      picture => {
        glyphs.set(key, picture?.svg ?? null);
        if (!gone) drew(picture?.svg ?? null);
      },
      () => glyphs.set(key, null),
    );
    return () => void (gone = true);
  }, [key]);
  return svg ? (
    <img
      class="nvg-glyph"
      style="width:18px;height:18px;object-fit:contain"
      alt=""
      draggable={false}
      src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`}
    />
  ) : (
    <span class="nvg-glyph" style="width:18px;height:18px"></span>
  );
};

const glyph = (scheme: string, code: string): VNode => <Glyph scheme={scheme} code={code} />;

/** The groups of the Toolbox for a symbol set (app6b or app6d); came is told when its symbols arrived. */
export function toolboxGroups(set: string, came: () => void): readonly ToolboxGroup[] {
  const groups: ToolboxGroup[] = [
    {
      title: 'Formations',
      folded: true,
      entries: FORMATIONS.map(([letter, digits, label]) => ({
        id: `s:${formationCode(set, letter, digits)}`,
        label: `Infantry ${label.toLowerCase()}`,
        draws: 'place',
        drawing: glyph(set, formationCode(set, letter, digits)),
      })),
    },
  ];
  const catalogue = catalogueOf(set, came);
  if (!catalogue) return [...groups, { title: 'Loading the symbols', entries: [] }];
  const byGroup = new Map<string, ToolboxEntry[]>();
  for (const one of catalogue) {
    const entries = byGroup.get(one.group) ?? [];
    entries.push({
      id: `s:${one.code}`,
      label: one.name,
      hint: `${one.path}${hintOf(one)}`,
      draws: placedOnce(one) ? 'place' : 'places',
      drawing: glyph(set, one.code),
    });
    byGroup.set(one.group, entries);
  }
  for (const [title, entries] of byGroup) groups.push({ title, folded: true, entries });
  return groups;
}
