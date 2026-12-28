/* What the agent can do with the hierarchy of a project. */
import type { Workspace } from '../../stores/shared';
import type { Opened } from '../../stores/opened';
import type { Call } from '../../../calls/core';
import type { Node } from '../../nodes';
import type { AgentTool } from '../function';
import { hierarchyItemFunctions } from './hierarchy-tools/hierarchy-items';
import { hierarchyPlaceFunctions } from './hierarchy-tools/hierarchy-places';
import { hierarchyNoteFunctions } from './hierarchy-tools/hierarchy-notes';

/** The functions of the hierarchy and of the canvas of its levels, for the person whose call asked. */
export function hierarchyTools(
  workspace: Workspace,
  opened: Opened,
  nextCall: () => Call,
  readable: (node: Node) => boolean,
): AgentTool[] {
  const hierarchyItems = hierarchyItemFunctions(workspace, opened, nextCall, readable);
  const { listItems, addItem, renameItem } = hierarchyItems;
  const hierarchyPlaces = hierarchyPlaceFunctions(nextCall, hierarchyItems);
  const { readCanvas, placeItem, renameFile, addFile } = hierarchyPlaces;
  const { addNote, changeNote, removeNote, showAs, connect, disconnect, moveItem } = hierarchyNoteFunctions(
    nextCall,
    hierarchyPlaces,
    hierarchyItems,
  );
  return [
    listItems,
    readCanvas,
    addItem,
    renameItem,
    placeItem,
    renameFile,
    addFile,
    addNote,
    changeNote,
    removeNote,
    showAs,
    connect,
    disconnect,
    moveItem,
  ];
}
