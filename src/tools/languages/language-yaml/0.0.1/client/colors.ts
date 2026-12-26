/* The colors of the YAML files in the text editor: those of IntelliJ IDEA (library-color-schemes). */
import { colorsFor, yamlColors } from '../../../../libraries/library-color-schemes/0.0.1/client/public';
import { named } from '../tool';

export const colors = colorsFor(
  yamlColors(
    named.name,
    `# a comment
name: Meter readings
defaults: &defaults
  unit: 'kWh'
  title: "Readings of today"
meters:
  - id: 12
    settings: *defaults
    tags: [north, active]
    notes: |
      The meter is read
      every night.
`,
  ),
);
