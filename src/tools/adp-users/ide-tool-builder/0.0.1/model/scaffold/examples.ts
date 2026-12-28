/* The example a new tool starts with, by what its documents are: the file of one, as the tool writes it. */

const IDENTITY = `id: 3v0c4k1x8p2m7q5r9t6w0y4z1
name: "First example"
kind: adp/@TOOL@@@VERSION@
`;
const DESIGNER = `entries:
  - { id: 1h8k2m5p7r9t3v6x0z4b8d2f5, name: "First entry", about: "What this entry is about." }
  - { id: 2j9l3n6q8s0u4w7y1a5c9e3g6, name: "Second entry" }
`;
const DIAGRAM = `things:
  - { id: 1h8k2m5p7r9t3v6x0z4b8d2f5, name: "First thing", x: 60, y: 60 }
  - { id: 2j9l3n6q8s0u4w7y1a5c9e3g6, name: "Second thing", x: 320, y: 160 }
relations:
  - { id: 3k0m4p7r9t1v5x8z2b6d0f4h7, from: 1h8k2m5p7r9t3v6x0z4b8d2f5, to: 2j9l3n6q8s0u4w7y1a5c9e3g6, says: "leads to" }
`;
const EDITOR = `# First example

Write here.
`;

export const EXAMPLES = { identity: IDENTITY, designer: DESIGNER, diagram: DIAGRAM, editor: EDITOR } as const;
