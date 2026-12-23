/* What a new Python project starts with: the pyproject.toml uv init writes, with pytest for whoever works on it; where the
   agent adds one, the same file, which holds nothing but the project. It is not built as a package until a person says
   how ([build-system]), so its code runs from its folder as it is. */

/* a name Python packages take, made of the item's: in lower case, its words joined by hyphens */
const projectName = (name: string): string =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'project';

export const newExampleFile = (name: string): string => `[project]
name = "${projectName(name)}"
version = "0.1.0"
requires-python = ">=3.12"
dependencies = []

[dependency-groups]
dev = ["pytest>=8"]
`;
export const newEmptyFile = newExampleFile;
