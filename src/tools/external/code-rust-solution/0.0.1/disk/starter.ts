/* What a new Rust solution starts with: a Cargo.toml of a workspace whose members are the folders of crates/, with the
   resolver of the edition its crates share; where the agent adds one, the same workspace without members. The file holds
   no name: a workspace has none, and the item is named by its level. */
export const newExampleFile = (_name: string): string => `[workspace]
resolver = "3"
members = ["crates/*"]

[workspace.package]
version = "0.1.0"
edition = "2024"
`;
export const newEmptyFile = (_name: string): string => `[workspace]
resolver = "3"
members = []
`;
