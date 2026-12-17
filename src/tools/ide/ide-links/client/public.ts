/* What a tool uses of linking (ide-links) by importing it, beside host.links: the list that picks a document or an item
   of the project by what is typed, the one list of @. A tool that imports it names ide-links in its needs
   (test/unit/tool-interface.test.ts). */
export { ProjectPicker, type Picked } from './pick.tsx';
