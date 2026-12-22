# Shared settings of this folder. Committed with the project.
id: azd8op04xkfn5q16viyq6ocin
name: "Crates"
kind: adp/structure-group@0.0.1
accepts: [adp/structure-group]
children:
  - { id: 1dynjtmnmp4eza05srmjw9v8z, folder: meter-readings }
  - { id: 5yrgtyxyqaajtirltyvveei7d, folder: meter-service }
  - { id: 5dyy1jmcqhfi53rrqefvhhu21, folder: meter-cli }
canvas:
  - { place: 1dynjtmnmp4eza05srmjw9v8z, x: 255, y: 0 }
  - { place: 5yrgtyxyqaajtirltyvveei7d, x: 0, y: 0 }
  - { place: 5dyy1jmcqhfi53rrqefvhhu21, x: 0, y: 190 }
  - { from: 5yrgtyxyqaajtirltyvveei7d, to: 1dynjtmnmp4eza05srmjw9v8z }
  - { from: 5dyy1jmcqhfi53rrqefvhhu21, to: 1dynjtmnmp4eza05srmjw9v8z }
