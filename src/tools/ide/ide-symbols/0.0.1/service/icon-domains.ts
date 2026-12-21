/* Icons per domain, in the 16px stroke style of the icon set, as plain data in icon-domains.json: a domain is its
   name, the words it is found by, and its icons, each with its name, label, search words and drawing, one icon a line.
   An icon without a drawing is one the icon set already has, offered under this domain as well. A drawing is the
   inside of an SVG of 16 by 16 that strokes in the current colour; an icon is added by adding its line. */
import data from './icon-domains.json';

export type DomainIcon = [name: string, label: string, words: string, drawing?: string];
export type Domain = [name: string, words: string, icons: DomainIcon[]];

interface Kept {
  name: string;
  words: string;
  icons: Array<{ name: string; label: string; words: string; drawing?: string }>;
}

export const DOMAINS: Domain[] = (data as Kept[]).map(domain => [
  domain.name,
  domain.words,
  domain.icons.map((icon): DomainIcon =>
    icon.drawing ? [icon.name, icon.label, icon.words, icon.drawing] : [icon.name, icon.label, icon.words],
  ),
]);
