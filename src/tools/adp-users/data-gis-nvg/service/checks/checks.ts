/* What is wrong in the file of NATO Vector Graphics data (etalii.adp spec 117, FR-010, FR-011, FR-014, FR-024,
   contracts/findings.md), checked on the service whenever the file is another: where it stops being well-formed XML, a
   root that is not NVG's nvg, every finding of the schema of its version (library-xsd) as an error at its line and
   column, a version no schema is held of as one warning, and each symbol that cannot be drawn as a warning at its
   element. Where the entry of the file says which version it is read as, the file is checked against that one, and a
   version the file declares that differs is a warning that says how to set it. */
import type { Finding } from '../../../../_service/statement';
import { checkXml } from '../../../library-xsd/public';
import { drawnCode, isSymbolCode, schemeOf } from '../../../library-mil-sym/public';
import { allOf, NVG_NAMESPACE, placeOf, readNvg, type NvgElement } from '../../format/read';
import { versionFor, versionOf, VERSIONS } from '../../format/versions';

/* what a symbol of an element is wrong in, where it cannot be drawn */
function symbolWrong(element: NvgElement): string | undefined {
  const symbol = element.symbol;
  if (!symbol) return undefined;
  const said = `${symbol.scheme}:${symbol.code}`;
  const scheme = schemeOf(symbol.scheme);
  if (!scheme) return `The symbol ${said} is of the scheme "${symbol.scheme}", which is drawn as a plain marker.`;
  if (!isSymbolCode(symbol.scheme, symbol.code))
    return `The symbol ${said} is not a code of ${scheme.label}, so it is drawn as a plain marker.`;
  if (!scheme.drawn) return `The symbol ${said} is of ${scheme.label}, which is drawn as a plain marker.`;
  if (!drawnCode(symbol.scheme, symbol.code))
    return `The symbol ${said} is no ${scheme.label} symbol that has one in APP-6D, so it is drawn as a plain marker.`;
  return undefined;
}

export async function checks(file: {
  readonly text: string;
  readonly keys?: Readonly<Record<string, string>>;
}): Promise<readonly Finding[]> {
  const text = file.text;
  if (!text.trim()) return [{ message: 'The file is empty: it holds no NVG.', severity: 'error', line: 1, column: 1 }];
  const document = readNvg(text);
  if (document.fault)
    return [
      {
        message: `The file is not well-formed XML: ${document.fault.message}`,
        severity: 'error',
        line: document.fault.line,
        column: document.fault.column,
      },
    ];
  const root = document.root ? placeOf(text, document.root.tag.start) : { line: 1, column: 1 };
  if (document.namespace !== NVG_NAMESPACE)
    return [
      {
        message: `The root is not the nvg of NVG 2.0: its namespace is ${document.namespace ? `"${document.namespace}"` : 'none'}, and NVG's is "${NVG_NAMESPACE}".`,
        severity: 'error',
        ...root,
      },
    ];
  const found: Finding[] = [];
  /* the version the entry of the file in the .adp of its level reads it as (FR-017, FR-019) */
  const entry = versionOf(file.keys?.nvg);
  if (entry && document.version !== undefined && document.version !== entry.version)
    found.push({
      message: `The file says it is NVG ${document.version}, and its entry reads it as NVG ${entry.version}: it is checked against ${entry.version}. Set the file's version to ${entry.version}, or the NVG version of its entry in Properties.`,
      severity: 'warning',
      ...root,
    });
  else if (document.version !== undefined && !versionOf(document.version))
    found.push({
      message: `The file says it is NVG ${document.version}, and Plicea holds the schema of ${VERSIONS.map(one => one.version).join(', ')} only: it is checked against ${versionFor(undefined, undefined).version}.`,
      severity: 'warning',
      ...root,
    });
  const version = versionFor(entry?.version, document.version);
  for (const finding of await checkXml(text, version.schemas))
    found.push({
      message: finding.message,
      severity: finding.severity,
      ...(finding.line ? { line: finding.line } : {}),
      ...(finding.column ? { column: finding.column } : {}),
    });
  for (const element of allOf(document.elements)) {
    const wrong = symbolWrong(element);
    if (wrong) found.push({ message: wrong, severity: 'warning', line: element.line, column: element.column });
  }
  return found;
}
