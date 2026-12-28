/* What an item of the hierarchy is set to, as the agent a person set reads and changes it: how it looks, what may be
   added to it, the tools added to it, the repository a link follows, and its removal. What the hierarchy holds and what
   stands on its canvases is in hierarchy.ts. Every change is the call a person's page makes (Server.run), so it is the
   same command, kept for Undo and shown in every window. */
import type { Call } from '../../calls/core';
import type { Opened } from '../stores/opened';
import type { Workspace } from '../stores/shared';
import type { AgentTool } from './function';
import { itemLookFunctions } from './items/item-looks';
import { itemSettingFunctions } from './items/item-settings';

/** The functions of what an item is set to, for the person whose call asked. */
export function itemTools(workspace: Workspace, opened: Opened, nextCall: () => Call): AgentTool[] {
  const itemLooks = itemLookFunctions(workspace, opened, nextCall);
  const { readItem, removeItem, findIcons, setLook, setAccepted } = itemLooks;
  const { addTool, removeTool, linkRepository, setLinkRef, updateLink, setSetting } = itemSettingFunctions(
    nextCall,
    itemLooks,
  );
  return [
    readItem,
    removeItem,
    findIcons,
    setLook,
    setAccepted,
    addTool,
    removeTool,
    linkRepository,
    setLinkRef,
    updateLink,
    setSetting,
  ];
}

/** What the agent is told of what an item is set to. */
export const ITEMS_ABOUT =
  'read_item reads what any item is set to: its icon and colour, what can be added to it, the tools added to it and the repository a link follows. set_item_look, set_accepted_kinds, add_tool, remove_tool, link_repository, set_link_ref and set_file_setting change that, and remove_item deletes an item with everything under it.';
