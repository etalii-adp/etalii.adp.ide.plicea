/* The colors of the .adp files in the text editor: these are YAML, and have the colors IntelliJ IDEA gives that
   (library-color-schemes). */
import { colorsFor, yamlColors } from '../../../../libraries/library-color-schemes/0.0.1/client/public';
import { named } from '../tool';

export const colors = colorsFor(
  yamlColors(
    named.name,
    `# the settings of a level
id: '0c1hz9ad4s4nq4bcvkp2q0bbz'
name: "Metering"
kind: area
defaults: &defaults
  color: blue
accepts: [area, group]
items:
  - name: Readings
    look: *defaults
    about: |
      What the meters say,
      read every night.
`,
  ),
);
