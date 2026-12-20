/* The web shop of the standalone IDE's examples, as the Atlas Platform holds it: the document the tests of the
   Hierarchical Requirement Designer read, with the registration beside it. The tests run from the repository's
   folder. */
import { readFileSync } from 'node:fs';

const at = (file: string): string => readFileSync(`examples/atlas-platform/requirements/web-shop/${file}`, 'utf8');
export const WEB_SHOP = at('web-shop.md');
export const WEB_SHOP_REGISTRATION = at('web-shop.adp');
