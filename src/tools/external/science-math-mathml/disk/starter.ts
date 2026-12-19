/* What a new sheet of mathematics starts with: where a person adds one, a short derivation on one numbered card, the
   equation 2x + 6 = 10 solved step by step with a justification for each step, to show what the designer is for; where
   the agent adds one, a sheet with no cards yet, which it fills itself. */
const EMPTY = [
  '<math xmlns="http://www.w3.org/1998/Math/MathML" display="block" data-adp-sheet="1">',
  '  <mtable columnalign="left" rowspacing="1em">',
  '  </mtable>',
  '</math>',
  '',
].join('\n');

export const newExampleFile = (): string =>
  [
    '<math xmlns="http://www.w3.org/1998/Math/MathML" display="block" data-adp-sheet="1">',
    '  <mtable columnalign="left" rowspacing="1em">',
    '    <mtr data-adp-card="c9ylfc3xcl67ctk981wvqmzqzv" data-adp-x="40" data-adp-y="40" data-adp-numbered="">',
    '      <mtd>',
    '        <mtable columnalign="right left" displaystyle="true">',
    '          <mtr data-adp-step="s1oihd9al7xn22d6bmm4d07107"><mtd><mrow><mn>2</mn><mi>x</mi><mo>+</mo><mn>6</mn></mrow></mtd><mtd><mrow><mo>=</mo><mn>10</mn></mrow></mtd></mtr>',
    '          <mtr data-adp-step="s7qs4ef03h882snl9ttowle11i" data-adp-why="subtract 6 from both sides"><mtd><mrow><mn>2</mn><mi>x</mi></mrow></mtd><mtd><mrow><mo>=</mo><mn>4</mn></mrow></mtd></mtr>',
    '          <mtr data-adp-step="s1s736pimhtxfxv088gvi02mkj" data-adp-why="divide both sides by 2"><mtd><mi>x</mi></mtd><mtd><mrow><mo>=</mo><mn>2</mn></mrow></mtd></mtr>',
    '        </mtable>',
    '      </mtd>',
    '    </mtr>',
    '  </mtable>',
    '</math>',
    '',
  ].join('\n');

export const newEmptyFile = (): string => EMPTY;
