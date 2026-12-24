# Shared settings of this folder. Committed with the project.
id: 65184dbwnxmjjm0qf88aq9qjm
name: "Workflows"
kind: adp/structure-group@0.0.1
accepts: [adp/github-actions]
children:
  - { id: 3mh89d3wkbu5nmjxhdrioxm00, file: build.yml, name: "Build", kind: adp/github-actions@0.0.1 }
  - { id: edrnw0w4s19by3sxmsgvz5dsk, file: outputs.yml, name: "Outputs", kind: adp/github-actions@0.0.1 }
  - { id: 0b581ehxaew5pwxetgf93splr, file: release.yml, name: "Release", kind: adp/github-actions@0.0.1 }
  - { id: 0rdrnudpsng6pfwp69uir1v8w, file: winget.yml, name: "Winget", kind: adp/github-actions@0.0.1 }
  - { id: 0cn74qclhub6eik83hkui5fhd, file: coverage.yml, name: "Coverage", kind: adp/github-actions@0.0.1 }
  - { id: 9avqpl6pfjsbbqzuzpaxz49o7, file: diagnose.yml, name: "Diagnose", kind: adp/github-actions@0.0.1 }
