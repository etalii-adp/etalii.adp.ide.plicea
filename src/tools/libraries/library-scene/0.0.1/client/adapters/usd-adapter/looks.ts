/* How a material of a USD scene looks, as properties. */
import { type UsdLayer, type UsdPrim, numbersOf, propertyOf, textsOf } from '../../../usd/read';
import {
  type PropGroup,
  type PropRow,
  type Sheets,
  choice,
  numbered,
  typed,
} from '../../../../../../../core/client/portal/tool/kit';
import { type Box, hexOf, sharesOf, shown, typedNumber } from '../adapter';
import { PRIM_TYPES, groupOf, labelOf } from '../../../usd/schema';
import { editPrim, refers } from './usd-rows';
import { materialPicture, setMaterialPicture, setProperty } from '../../../usd/materials';
import { numberSaid, textSaid, tupleSaid } from '../../../usd/prims';
import { eachPrim } from '../../../usd/read-usd';

/* the attributes of the prim's type that are a number or one of a few words, as its type says them */
export function shape(prim: UsdPrim, sheets: Sheets<Box>, locked: boolean): PropGroup | false {
  const rows: PropRow[] = [];
  for (const [name, attribute] of Object.entries(PRIM_TYPES[prim.type]?.attributes ?? {})) {
    if (!attribute.label || name === 'visibility' || name === 'purpose') {
      continue;
    }
    const property = propertyOf(prim, name);
    const type = property?.type ?? attribute.types[0] ?? 'double';
    if (attribute.among) {
      const now = textsOf(property?.value)[0] ?? String(attribute.fallback ?? '');
      rows.push([
        attribute.label,
        choice(
          now,
          attribute.among,
          value => {
            editPrim(sheets, prim, (text, path) =>
              setProperty(text, path, { type, name, uniform: property?.uniform ?? true }, textSaid(value)),
            );
          },
          locked,
        ),
      ]);
    } else if (attribute.types.includes('double') || attribute.types.includes('float')) {
      const value = property?.value;
      if (property && typeof value !== 'number') {
        continue;
      }
      rows.push([
        attribute.label,
        numbered(
          typeof value === 'number' ? shown(value) : attribute.fallback === undefined ? '' : String(attribute.fallback),
          said => {
            const number = typedNumber(said);
            editPrim(sheets, prim, (text, path) =>
              setProperty(text, path, { type, name }, number === undefined ? null : numberSaid(number)),
            );
          },
          locked,
        ),
      ]);
    }
  }
  return rows.length > 0 && [labelOf(prim.type), rows];
}

function colourRow(
  label: string,
  prim: UsdPrim,
  name: string,
  type: string,
  list: boolean,
  sheets: Sheets<Box>,
  locked: boolean,
): PropRow {
  const now = numbersOf(propertyOf(prim, name)?.value);
  return [
    label,
    typed(
      hexOf(now),
      value => {
        const shares = sharesOf(value);
        if (shares || !value.trim()) {
          editPrim(sheets, prim, (text, path) =>
            setProperty(
              text,
              path,
              { type, name },
              shares ? (list ? `[${tupleSaid(shares)}]` : tupleSaid(shares)) : null,
            ),
          );
        }
      },
      locked,
    ),
  ];
}

/* The properties of a material. */
export function looks(layer: UsdLayer, prim: UsdPrim, sheets: Sheets<Box>, locked: boolean): PropGroup | false {
  const group = groupOf(prim.type);
  if (group === 'geometry' || refers(prim) || prim.type === 'Xform') {
    const materials = eachPrim(layer).filter(one => one.type === 'Material');
    const bound = propertyOf(prim, 'material:binding')?.targets?.[0] ?? '';
    return [
      'Look',
      [
        ...(group === 'geometry'
          ? [colourRow('Colour', prim, 'primvars:displayColor', 'color3f[]', true, sheets, locked)]
          : []),
        [
          'Material',
          choice(
            bound,
            [['', 'None'], ...materials.map((one): [string, string] => [one.path, one.name])],
            value => {
              editPrim(sheets, prim, (text, path, named) =>
                setProperty(
                  text,
                  path,
                  { type: 'rel', name: 'material:binding' },
                  value ? `<${named.one(value)}>` : null,
                ),
              );
            },
            locked,
          ),
        ],
      ],
    ];
  }
  if (prim.type === 'Material') {
    const file = materialPicture(layer, prim.path);
    return [
      'Look',
      [
        [
          'Colour picture',
          typed(
            file,
            value => {
              if (value.trim() !== file) {
                editPrim(sheets, prim, (text, path) => setMaterialPicture(text, path, value.trim() || null));
              }
            },
            locked,
          ),
        ],
      ],
    ];
  }
  if (prim.type === 'Shader') {
    const number = (label: string, name: string): PropRow => {
      const value = propertyOf(prim, name)?.value;
      return [
        label,
        numbered(
          typeof value === 'number' ? shown(value) : '',
          said => {
            const typedIn = typedNumber(said);
            editPrim(sheets, prim, (text, path) =>
              setProperty(text, path, { type: 'float', name }, typedIn === undefined ? null : numberSaid(typedIn)),
            );
          },
          locked,
          { min: 0, max: 1, step: 0.05 },
        ),
      ];
    };
    return [
      'Surface',
      [
        colourRow('Colour', prim, 'inputs:diffuseColor', 'color3f', false, sheets, locked),
        colourRow('Glow', prim, 'inputs:emissiveColor', 'color3f', false, sheets, locked),
        number('Metal', 'inputs:metallic'),
        number('Roughness', 'inputs:roughness'),
        number('Opacity', 'inputs:opacity'),
      ],
    ];
  }
  if (group === 'light') {
    const value = propertyOf(prim, 'inputs:intensity')?.value;
    return [
      'Light',
      [
        colourRow('Colour', prim, 'inputs:color', 'color3f', false, sheets, locked),
        [
          'Intensity',
          numbered(
            typeof value === 'number' ? shown(value) : '',
            said => {
              const typedIn = typedNumber(said);
              editPrim(sheets, prim, (text, path) =>
                setProperty(
                  text,
                  path,
                  { type: 'float', name: 'inputs:intensity' },
                  typedIn === undefined ? null : numberSaid(typedIn),
                ),
              );
            },
            locked,
            { min: 0 },
          ),
        ],
      ],
    ];
  }
  return false;
}
