/* What a new BIM model is: an IFC4 file in meters with a project, a site, a building and its ground floor; and, where a
   person adds one, a small house on it whose walls, openings and roof follow a few parameters, to show what the tool is
   for. */
import { edited } from './format/edits/edits';
import { globalId } from './format/shapes/placing';
import { stepHead } from './format/step-write';

/** A model with nothing built in it yet. */
export function emptyModel(name: string, at?: string): string {
  const said = name.replace(/[^ -~]/g, '_').replace(/['\\]/g, '');
  const text = [
    ...stepHead(`${said}.ifc`, 'IFC4', at),
    `#1=IFCPROJECT('${globalId()}',$,'${said}',$,$,$,$,(#6),#2);`,
    '#2=IFCUNITASSIGNMENT((#3,#4,#5,#10));',
    '#3=IFCSIUNIT(*,.LENGTHUNIT.,$,.METER.);',
    '#4=IFCSIUNIT(*,.AREAUNIT.,$,.SQUARE_METRE.);',
    '#5=IFCSIUNIT(*,.VOLUMEUNIT.,$,.CUBIC_METRE.);',
    '#10=IFCSIUNIT(*,.PLANEANGLEUNIT.,$,.RADIAN.);',
    "#6=IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.E-05,#7,$);",
    '#7=IFCAXIS2PLACEMENT3D(#8,$,$);',
    '#8=IFCCARTESIANPOINT((0.,0.,0.));',
    "#11=IFCGEOMETRICREPRESENTATIONSUBCONTEXT('Body','Model',*,*,*,*,#6,$,.MODEL_VIEW.,$);",
    "#12=IFCGEOMETRICREPRESENTATIONSUBCONTEXT('Axis','Model',*,*,*,*,#6,$,.GRAPH_VIEW.,$);",
    'ENDSEC;',
    'END-ISO-10303-21;',
    '',
  ].join('\n');
  return edited(text, edit => edit.addStorey('Ground floor', 0)).text;
}

/** A small house whose measures follow its parameters. */
export function exampleModel(name: string, at?: string): string {
  let text = emptyModel(name, at);
  const step = <T>(does: Parameters<typeof edited<T>>[1]): T => {
    const done = edited(text, does);
    text = done.text;
    return done.made;
  };
  step(edit => {
    edit.setParameter('WallHeight', { value: 2.8 });
    edit.setParameter('WallThickness', { value: 0.3 });
    edit.setParameter('WindowHeight', { formula: '=WallHeight - 1.4' });
  });
  const [brick, plaster, tiles, concrete] = step(edit => [
    edit.addMaterial('Brick', { colour: [0.72, 0.42, 0.32], clear: 0 }),
    edit.addMaterial('Plaster', { colour: [0.92, 0.9, 0.85], clear: 0 }),
    edit.addMaterial('Roof tiles', { colour: [0.35, 0.36, 0.4], clear: 0 }),
    edit.addMaterial('Concrete', { colour: [0.7, 0.7, 0.68], clear: 0 }),
  ]);
  const outer = step(edit => {
    const type = edit.addType('wall', 'Outer wall');
    edit.setTypeMeasure(type, 'Thickness', '=WallThickness');
    edit.setTypeMeasure(type, 'Height', '=WallHeight');
    edit.assignMaterial([type], brick);
    return type;
  });
  const inner = step(edit => {
    const type = edit.addType('wall', 'Inner wall');
    edit.setTypeMeasure(type, 'Thickness', 0.1);
    edit.setTypeMeasure(type, 'Height', '=WallHeight');
    edit.assignMaterial([type], plaster);
    return type;
  });
  const pane = step(edit => {
    const type = edit.addType('window', 'Window');
    edit.setTypeMeasure(type, 'Height', '=WindowHeight');
    return type;
  });
  const corners = [
    [0, 0],
    [8, 0],
    [8, 6],
    [0, 6],
  ] as const;
  step(edit => {
    const slab = edit.addOutline(
      'slab',
      [
        [-0.15, -0.15],
        [8.15, -0.15],
        [8.15, 6.15],
        [-0.15, 6.15],
      ],
      { name: 'Floor' },
    );
    edit.assignMaterial([slab], concrete);
  });
  const [south, east, north, west] = corners.map((from, at) =>
    step(edit =>
      edit.addWall(from, corners[(at + 1) % 4] ?? from, {
        name: ['South wall', 'East wall', 'North wall', 'West wall'][at] ?? 'Wall',
        of: outer,
      }),
    ),
  );
  const middle = step(edit => edit.addWall([5, 0.15], [5, 5.85], { name: 'Inner wall', of: inner }));
  if (south && east && north && west) {
    step(edit => edit.addFilling('door', south, 1.5, { name: 'Front door', dims: { Width: 1 } }));
    step(edit => edit.addFilling('window', south, 3.5, { name: 'Kitchen window', of: pane }));
    step(edit => edit.addFilling('window', east, 3, { name: 'Bedroom window', of: pane, dims: { Width: 1.8 } }));
    step(edit => edit.addFilling('window', north, 5.5, { name: 'Living room window', of: pane, dims: { Width: 2.4 } }));
  }
  step(edit => edit.addFilling('door', middle, 4.5, { name: 'Inner door' }));
  step(edit => {
    edit.addOutline(
      'space',
      [
        [0.15, 0.15],
        [4.95, 0.15],
        [4.95, 5.85],
        [0.15, 5.85],
      ],
      { name: 'Living room', dims: { Height: 2.8 } },
    );
    edit.addOutline(
      'space',
      [
        [5.05, 0.15],
        [7.85, 0.15],
        [7.85, 5.85],
        [5.05, 5.85],
      ],
      { name: 'Bedroom', dims: { Height: 2.8 } },
    );
  });
  step(edit => {
    const roof = edit.addAt('roof', [4, 3], 0, { name: 'Roof', dims: { Length: 9, Span: 7, Rise: 2.2, Base: 2.8 } });
    edit.setMeasure(roof, 'Base', '=WallHeight');
    edit.assignMaterial([roof], tiles);
  });
  return text;
}
