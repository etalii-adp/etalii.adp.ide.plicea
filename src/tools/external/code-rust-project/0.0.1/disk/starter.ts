/* What a new Rust project starts with: the Cargo.toml of a crate in the latest edition, as cargo new writes one; where
   the agent adds one, the same file, which holds nothing but its package. */

/* a name cargo takes, made of the item's: in lower case, its words joined by hyphens, starting with no digit */
const crateName = (name: string): string =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^[-0-9]+|-$/g, '') || 'crate';

export const newExampleFile = (name: string): string => `[package]
name = "${crateName(name)}"
version = "0.1.0"
edition = "2024"

[dependencies]
`;
export const newEmptyFile = newExampleFile;
