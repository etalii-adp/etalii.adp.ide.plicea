/* What a new Python solution starts with: a pyproject.toml of a uv workspace whose members are the folders of packages/,
   with pytest for whoever works on it; where the agent adds one, the same workspace without members. The file holds no
   name: a workspace that is no project itself has none, and the item is named by its folder. */
const newWorkspace = (members: string): string => `[tool.uv.workspace]
members = [${members}]

[dependency-groups]
dev = ["pytest>=8"]
`;
export const newExampleFile = (_name: string): string => newWorkspace('"packages/*"');
export const newEmptyFile = (_name: string): string => newWorkspace('');
