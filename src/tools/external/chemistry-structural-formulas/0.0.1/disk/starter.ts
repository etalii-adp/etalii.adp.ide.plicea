/* What a new structural formula starts with: where a person adds one, a molecule of ethanol, drawn and titled, to show
   what the designer is for; where the agent adds one, a file of the Chemical Markup Language with no molecules yet,
   which it fills itself. */
const EMPTY = '<?xml version="1.0" encoding="UTF-8"?>\n<cml xmlns="http://www.xml-cml.org/schema">\n</cml>\n';

export const newExampleFile = (): string =>
  [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<cml xmlns="http://www.xml-cml.org/schema">',
    '  <molecule id="makd55h3sl2oqezsqmhztnh7rz" title="Ethanol">',
    '    <atomArray>',
    '      <atom id="abfrebhhyjrjrsvh67q8ts209h" elementType="C" x2="-1.299" y2="0.25"/>',
    '      <atom id="a7jm8qp1u0dd7ps483rq53srvz" elementType="C" x2="0" y2="-0.5"/>',
    '      <atom id="a8spiwa56336dlmvgaja8fl9p9" elementType="O" x2="1.299" y2="0.25"/>',
    '    </atomArray>',
    '    <bondArray>',
    '      <bond id="b16z286nbsp343l52il7g01mds" atomRefs2="abfrebhhyjrjrsvh67q8ts209h a7jm8qp1u0dd7ps483rq53srvz" order="1"/>',
    '      <bond id="bbaz6966x0puti142xpfzh8olj" atomRefs2="a7jm8qp1u0dd7ps483rq53srvz a8spiwa56336dlmvgaja8fl9p9" order="1"/>',
    '    </bondArray>',
    '  </molecule>',
    '</cml>',
    '',
  ].join('\n');

export const newEmptyFile = (): string => EMPTY;
