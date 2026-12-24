# Shared settings of this folder. Committed with the project.
id: b8my2aljerw5ijq9ad5u1y0as
name: "Smart Meter Hub"
kind: adp/structure-group@0.0.1
icon: code
accepts: [adp/code-rust-solution, adp/code-rust-project, adp/structure-group]
tools: [adp/code-rust-dependencies]
children:
  - { id: dwi2eur4lsskuodwrpblsgfy6, file: Cargo.toml, name: "atlas-meters", kind: adp/code-rust-solution@0.0.1, tools: [adp/code-rust-tests] }
  - { id: azd8op04xkfn5q16viyq6ocin, folder: crates }
canvas:
  - { place: dwi2eur4lsskuodwrpblsgfy6, x: 0, y: 0 }
  - { place: azd8op04xkfn5q16viyq6ocin, x: 255, y: 0 }
  - { from: dwi2eur4lsskuodwrpblsgfy6, to: azd8op04xkfn5q16viyq6ocin }
