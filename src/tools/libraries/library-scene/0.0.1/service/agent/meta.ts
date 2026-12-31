/* What each function of the scene tools' agent statements tells the agent beside its name, description and parameters
   (src/core/platform/service/agent.ts, AgentFunctionMeta): its title, what calling it does, and when to use it. */
import type { AgentFunctionMeta } from '../../../../../../core/platform/service/agent';

export const usdMeta: Readonly<Record<string, AgentFunctionMeta>> = {
  read_scene: { title: 'Read the scene', effect: { does: 'reads', repeatable: true } },
  read_prim: { title: 'Read a prim as its USD text', effect: { does: 'reads', repeatable: true } },
  add_prim: {
    title: 'Add a prim',
    effect: { does: 'adds' },
    examples: [{ type: 'Cube', name: 'Crate', parent: '/World', position: [0, 0.5, 0] }],
  },
  add_model: {
    title: 'Add a model file to the scene',
    effect: { does: 'adds' },
    when: 'Use it to place a .gltf, .glb or .usda file of the project in the scene, as a reference.',
    examples: [{ file: './models/pump.glb', name: 'Pump', parent: '/World' }],
  },
  place_prim: { title: 'Move, turn or scale a prim', effect: { does: 'changes', repeatable: true } },
  set_key: {
    title: 'Set a key of a prim at a time',
    effect: { does: 'changes', repeatable: true },
    examples: [{ prim: '/World/Crane/Hook', time: 48, position: [0, 6, 0] }],
  },
  remove_key: { title: 'Remove a key of a prim', effect: { does: 'removes' } },
  set_attribute: {
    title: 'Set an attribute of a prim',
    effect: { does: 'changes', repeatable: true },
    examples: [{ prim: '/World/Ball', type: 'double', name: 'radius', value: '0.75' }],
  },
  set_look: { title: 'Set the color or the material of a prim', effect: { does: 'changes', repeatable: true } },
  set_material_picture: {
    title: 'Give a material a picture for its color',
    effect: { does: 'changes', repeatable: true },
    examples: [{ material: '/World/Looks/Gravel', file: './textures/gravel.png' }],
  },
  set_physics: { title: 'Make a prim a rigid body or a collider', effect: { does: 'changes', repeatable: true } },
  rename_prim: { title: 'Rename a prim', effect: { does: 'changes' } },
  move_prim: { title: 'Put a prim under another', effect: { does: 'changes' } },
  duplicate_prim: { title: 'Copy a prim', effect: { does: 'adds' } },
  remove_prims: { title: 'Remove prims', effect: { does: 'removes' } },
  set_stage: {
    title: 'Set the up axis, units, default prim and time of the stage',
    effect: { does: 'changes', repeatable: true },
  },
};

export const gltfMeta: Readonly<Record<string, AgentFunctionMeta>> = {
  read_model: { title: 'Read the model', effect: { does: 'reads', repeatable: true } },
  add_node: { title: 'Add a node', effect: { does: 'adds' } },
  place_node: { title: 'Move, turn or scale a node', effect: { does: 'changes', repeatable: true } },
  move_node: { title: 'Put a node under another', effect: { does: 'changes' } },
  duplicate_node: { title: 'Copy a node', effect: { does: 'adds' } },
  remove_nodes: { title: 'Remove nodes', effect: { does: 'removes' } },
  rename_part: { title: 'Rename a part of the model', effect: { does: 'changes', repeatable: true } },
  add_material: { title: 'Add a material', effect: { does: 'adds' } },
  set_material: {
    title: 'Set the look of a material',
    effect: { does: 'changes', repeatable: true },
    examples: [{ material: 'materials/0', base_colour: [0.8, 0.1, 0.1, 1], roughness: 0.4 }],
  },
  assign_material: { title: 'Give a node a material', effect: { does: 'changes', repeatable: true } },
  remove_animation: { title: 'Remove an animation', effect: { does: 'removes' } },
  set_image_file: { title: 'Set the file of a picture', effect: { does: 'changes', repeatable: true } },
  set_picture: {
    title: 'Give a material a picture',
    effect: { does: 'changes', repeatable: true },
    examples: [{ material: 'materials/0', picture: 'colour', file: 'textures/steel.png' }],
  },
};
export const storyMeta: Readonly<Record<string, AgentFunctionMeta>> = {
  read_story: { title: 'Read the story', effect: { does: 'reads', repeatable: true } },
  set_scene: { title: 'Say which scene the story is about', effect: { does: 'changes', repeatable: true } },
  add_shot: {
    title: 'Add a shot',
    effect: { does: 'adds' },
    examples: [{ name: 'Arrival', seconds: 5, camera: '/World/Cameras/Overview', caption: 'The yard from the gate.' }],
  },
  change_shot: { title: 'Change a shot', effect: { does: 'changes', repeatable: true } },
  move_shot: { title: 'Move a shot in the storyline', effect: { does: 'changes' } },
  remove_shot: { title: 'Remove a shot', effect: { does: 'removes' } },
  add_interaction: {
    title: 'Add an interaction',
    effect: { does: 'adds' },
    examples: [{ name: 'Open the pump', on: '/World/Pump', does: 'go', shot: 'Pump' }],
  },
  change_interaction: { title: 'Change an interaction', effect: { does: 'changes', repeatable: true } },
  remove_interaction: { title: 'Remove an interaction', effect: { does: 'removes' } },
  add_effect: {
    title: 'Add an effect',
    effect: { does: 'adds' },
    examples: [{ name: 'Overheating', kind: 'smoke', on: '/World/Pump', shots: ['Pump'] }],
  },
  change_effect: { title: 'Change an effect', effect: { does: 'changes', repeatable: true } },
  remove_effect: { title: 'Remove an effect', effect: { does: 'removes' } },
};
