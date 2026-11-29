/* Icons per domain, in the 16px stroke style of the icon set. A domain is its name, the words it is found by, and its
   icons: name, label, search words and the drawing. An icon without a drawing is one the icon set already has, offered
   under this domain as well. */
const circle = (x: number, y: number, radius: number): string => `<circle cx="${x}" cy="${y}" r="${radius}"/>`;

export type DomainIcon = [name: string, label: string, words: string, drawing?: string];
export type Domain = [name: string, words: string, icons: DomainIcon[]];

const path = (data: string, more = ''): string => `<path d="${data}"${more}/>`;
const ellipse = (x: number, y: number, rx: number, ry: number): string =>
  `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}"/>`;
const rect = (x: number, y: number, width: number, height: number, rx = 1): string =>
  `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${rx}"/>`;
/* small filled points, at x y pairs */
const dots = (...coordinates: number[]): string => {
  let data = '';
  for (let i = 0; i < coordinates.length; i += 2) data += `M${coordinates[i]} ${coordinates[i + 1]}h.01`;
  return path(data, ' stroke-width="1.8"');
};
/* a part that is filled, not stroked */
const fill = (data: string, opacity = 1): string =>
  path(data, ` fill="currentColor" stroke="none" opacity="${opacity}"`);
const turned = (degrees: number, data: string): string => path(data, ` transform="rotate(${degrees} 8 8)"`);

const cloudTop = 'M4.5 10.5a2.8 2.8 0 01-.3-5.6 3.6 3.6 0 017-.7 3.1 3.1 0 01-.4 6.3z';
const blade = 'M8 6.7C6.4 5 6.4 2.6 8 1.5 9.6 2.6 9.6 5 8 6.7z';
const leafBlade = 'M8 6.8C5.8 5.8 5.2 3.2 6.8 1.7 9 2.3 10 4.6 8 6.8z';
const grains = (y: number): string =>
  `M8 ${y}c-1.5 0-2.5-1-2.5-2.5 1.5 0 2.5 1 2.5 2.5zM8 ${y}c1.500 0 2.500-1 2.500-2.500-1.500 0-2.500 1-2.500 2.500z`;
const ticketEdge = 'M1.5 4h13v2.5a1.5 1.5 0 000 3V12h-13V9.5a1.5 1.5 0 000-3z';
const hand = 'M1.5 10.5H4l2.5 1.500h3M1.500 13.500H4l2 1h3.500l5-3.500';

export const DOMAINS: Domain[] = [
  [
    'Academic',
    'academia university college higher education scholarship',
    [
      [
        'mortarboard',
        'Mortarboard',
        'graduation cap degree graduate',
        path('M1.5 6L8 3l6.5 3L8 9zM4 7.500V11c0 1 1.800 2 4 2s4-1 4-2V7.500M14.500 6v4.500'),
      ],
      [
        'diploma',
        'Diploma',
        'degree certificate award',
        path('M1.5 3h13v7.500h-13zM4 5.500h8M4 8h4M10 10.500v4l1.500-1 1.500 1v-4'),
      ],
      [
        'campus',
        'Campus',
        'university building faculty',
        path(
          'M1.5 14h13M2.500 14V8.500h4M9.500 8.500h4V14M6.500 14V5.500L8 4l1.500 1.500V14M8 4V1.500h2M4.500 10.500v1.500M11.500 10.500v1.500',
        ),
      ],
      [
        'lecture',
        'Lecture',
        'teaching professor class course',
        path('M5.5 2.500h9v7h-6M1.500 14.500v-4a2 2 0 012-2H5l2.500-3M5.500 14.500v-3') + circle(3.5, 6, 1.5),
      ],
      [
        'thesis',
        'Thesis',
        'dissertation paper bound publication',
        path('M3.5 1.500h9v13h-9zM5.500 1.500v13M7.500 5h3M7.500 7.500h3'),
      ],
      [
        'library',
        'Library',
        'books shelf collection',
        path('M2 2.500h2.500v11H2zM4.500 4H7v9.500H4.500zM8.500 4.800l2.300-.6 2.400 8.700-2.300.6zM1.500 13.500h13'),
      ],
      [
        'quill',
        'Quill',
        'pen writing humanities history',
        path('M13.5 2C8 2 4.500 5 4.500 10.500c5 0 8.500-3.500 9-8.500zM4.500 10.500L2.500 14M4.500 10.500l5-5'),
      ],
      ['book', 'Book', 'literature reading'],
      ['atom', 'Atom', 'science physics'],
    ],
  ],
  [
    'Agriculture',
    'farming farm crops livestock agri food production',
    [
      [
        'tractor',
        'Tractor',
        'farm machine vehicle',
        path('M3.5 7.500V3h5l1 4.500h4.500v3M2.500 7.500h7M12 7.500V4.500M8.200 11h2.300') +
          circle(4.8, 10.8, 3.2) +
          circle(12.3, 12, 1.8),
      ],
      [
        'wheat',
        'Wheat',
        'grain crop cereal harvest',
        path('M8 14.500V3M8 3.500c-.8-.6-.8-1.400 0-2 .8.6.8 1.400 0 2z' + grains(6.5) + grains(9.5) + grains(12.5)),
      ],
      [
        'barn',
        'Barn',
        'farm building stable',
        path(
          'M2 14.500V6.500L4.500 3.500 8 1.500l3.500 2L14 6.500v8zM5.500 14.500V9.500h5v5M5.500 9.500l5 5M10.500 9.500l-5 5M7 5.500h2',
        ),
      ],
      [
        'silo',
        'Silo',
        'grain storage feed',
        path('M4.5 14.500V5.500a3.500 3.500 0 017 0v9zM4.500 8.500h7M4.500 11.500h7'),
      ],
      [
        'egg',
        'Egg',
        'poultry chicken',
        path('M8 2c2.5 0 4.500 4 4.500 7.500a4.500 4.500 0 01-9 0C3.500 6 5.500 2 8 2z'),
      ],
      [
        'irrigation',
        'Irrigation',
        'sprinkler watering',
        path('M8 14.500V9M6 14.500h4M6.500 9h3M8 7C6.500 5 4.500 4.500 2 5M8 7c1.500-2 3.500-2.500 6-2M8 6.500V2.500') +
          dots(3, 8, 13, 8, 5.5, 2.8, 10.5, 2.8),
      ],
      [
        'fence',
        'Fence',
        'pasture field boundary',
        path(
          'M3 4l1.5-2L6 4v10H3zM10 4l1.500-2L13 4v10h-3zM1.500 6.500H3M6 6.500h4M13 6.500h1.500M1.500 11H3M6 11h4M13 11h1.500',
        ),
      ],
      ['seedling', 'Seedling', 'plant sprout growth'],
      ['leaf', 'Leaf', 'plant organic'],
    ],
  ],
  [
    'Animals and veterinary',
    'pets vet animal care zoo wildlife',
    [
      [
        'paw',
        'Paw',
        'pet dog cat animal',
        path(
          'M8 8.500c2 0 3.500 2 3.500 3.500s-1 2-2 2c-.8 0-1-.4-1.500-.4s-.7.4-1.500.4c-1 0-2-.5-2-2S6 8.500 8 8.500z',
        ) +
          ellipse(3.5, 7.2, 1.1, 1.5) +
          ellipse(6.2, 4, 1.1, 1.6) +
          ellipse(9.8, 4, 1.1, 1.6) +
          ellipse(12.5, 7.2, 1.1, 1.5),
      ],
      [
        'bone',
        'Bone',
        'dog treat skeleton',
        turned(
          -45,
          'M4.5 6.500h7a1.700 1.700 0 113 1.500 1.700 1.700 0 11-3 1.500h-7a1.700 1.700 0 11-3-1.500 1.700 1.700 0 113-1.500z',
        ),
      ],
      [
        'bird',
        'Bird',
        'wildlife poultry',
        path(
          'M2 13c2.5-.5 4-2.500 4-5.500a3.500 3.500 0 016.800-1.200L14.500 7l-1.600.8c-.2 3.200-2.400 5.200-5.900 5.200zM7.500 13v1.500M10 12.500v2',
        ) + dots(10, 6.5),
      ],
      [
        'horseshoe',
        'Horseshoe',
        'horse equine luck',
        path('M2.5 14V8a5.500 5.500 0 0111 0v6h-2V8a3.500 3.500 0 00-7 0v6z'),
      ],
      ['fish', 'Fish', 'aquarium'],
      ['bug', 'Insect', 'pest beetle'],
    ],
  ],
  [
    'Arts and culture',
    'art museum heritage music theatre culture',
    [
      [
        'musicnote',
        'Music',
        'note song sound',
        path('M6 12.500V3l7.500-1.500v9.500M6 6l7.500-1.500') + circle(4.2, 12.5, 1.8) + circle(11.7, 11, 1.8),
      ],
      [
        'piano',
        'Piano',
        'keys instrument music',
        path('M1.5 3h13v10h-13zM4.750 8.500V13M8 8.500V13M11.250 8.500V13') +
          fill('M3.8 3h1.900v5.500H3.800zM7.050 3h1.900v5.500H7.050zM10.300 3h1.900v5.500h-1.900z'),
      ],
      [
        'easel',
        'Easel',
        'painting artwork canvas',
        path('M3 2.500h10V10H3zM8 1.500v1M5 10l-2 4.500M11 10l2 4.500M8 10v3M5 7.500l2-2.500 2 1.500 1.500-1.500'),
      ],
      [
        'vase',
        'Vase',
        'pottery ceramics antiquity archaeology',
        path(
          'M6 2h4M6.500 2c0 2-2.500 3.500-2.500 7 0 2.500 1.500 4 2.500 5h3c1-1 2.500-2.500 2.500-5 0-3.500-2.500-5-2.500-7M4 9h8',
        ),
      ],
      [
        'monument',
        'Monument',
        'column heritage museum classical',
        path(
          'M4 2.500h8M4 2.500v2M12 2.500v2M4.500 4.500h7M5.500 4.500v8M8 4.500v8M10.500 4.500v8M4.500 12.500h7M3.500 14.500h9',
        ),
      ],
      [
        'stage',
        'Stage',
        'theatre curtains performance',
        path(
          'M1.500 2.500h13M2.500 2.500v12M13.500 2.500v12M6 2.500c0 4-1.500 7-3.500 9M10 2.500c0 4 1.500 7 3.500 9M1.500 14.500h13',
        ),
      ],
      ['palette', 'Palette', 'painting colours'],
      ['brush', 'Brush', 'painting'],
    ],
  ],
  [
    'Automotive',
    'cars vehicles mobility motor oem dealer',
    [
      [
        'car',
        'Car',
        'vehicle sedan passenger',
        path('M3 11H1.500V8.500L4 8l1.500-3h5L13 8l1.500.5V11H13M6 11h4M4 8h9') +
          circle(4.5, 11, 1.5) +
          circle(11.5, 11, 1.5),
      ],
      [
        'carfront',
        'Car front',
        'vehicle fleet',
        path('M2.5 8L4 4h8l1.500 4M2 8h12v4.500H2zM3.500 12.500V14M12.500 12.500V14M6.500 10.500h3') +
          dots(4.5, 10.2, 11.5, 10.2),
      ],
      [
        'steering',
        'Steering wheel',
        'driver driving control',
        circle(8, 8, 6.2) + circle(8, 8, 1.5) + path('M1.8 8h4.700M9.500 8h4.700M8 9.500v4.700'),
      ],
      [
        'wheel',
        'Wheel',
        'tyre tire rim',
        circle(8, 8, 6.2) +
          circle(8, 8, 3.7) +
          path(
            'M8 7V4.300M8.950 7.700l2.570-.83M8.600 8.800l1.580 2.200M7.400 8.800l-1.580 2.200M7.050 7.700l-2.570-.83',
          ),
      ],
      [
        'engine',
        'Engine',
        'motor powertrain combustion',
        path(
          'M3.5 6.500h2l1-1.500h4v1.500H12v2h1.500v-1h1v5h-1v-1H12v2H6.500L5 12H3.500zM1.500 7.500v4M1.500 9.500h2M7 3h4M9 3v2',
        ),
      ],
      [
        'evcharge',
        'Charging station',
        'electric vehicle ev charger',
        path(
          'M3 14V3h6v11M2 14h8M9 7h1.500a1.500 1.500 0 011.500 1.500V11a1 1 0 002 0V6l-1.500-1.500M6.500 5L5 8h2l-1.500 3',
        ),
      ],
      [
        'fuelpump',
        'Fuel pump',
        'petrol gas station diesel',
        path('M3 14V2.500h6V14M2 14h8M4.500 4.500h3v3h-3zM9 8h1.500a1 1 0 011 1v2.500a1 1 0 002 0V5.500l-2-2'),
      ],
      [
        'carbattery',
        'Car battery',
        'accumulator 12v starter',
        path('M1.5 5h13v8.500h-13zM3.500 5V3H6v2M10 5V3h2.500v2M4 9h2.500M9.500 9H12M10.750 7.750v2.500'),
      ],
      [
        'gearshift',
        'Gear shift',
        'transmission manual gearbox',
        path('M4 4.200v7.600M8 4.200v7.600M12 4.200V8H4') +
          circle(4, 3, 1.2) +
          circle(8, 3, 1.2) +
          circle(12, 3, 1.2) +
          circle(4, 13, 1.2) +
          circle(8, 13, 1.2),
      ],
      [
        'headlight',
        'Headlight',
        'lamp beam lighting',
        path('M7 3.500C3.500 3.500 2 5.500 2 8s1.500 4.500 5 4.500zM9.500 5H14M9.500 8H14M9.500 11H14'),
      ],
      ['gauge', 'Speedometer', 'dashboard speed'],
      ['wrench', 'Service', 'workshop repair garage'],
    ],
  ],
  [
    'Aviation',
    'aerospace airline airport aircraft flight',
    [
      [
        'plane',
        'Plane',
        'aircraft airliner flight',
        path(
          'M8 1.500c.8 0 1.200 1 1.200 2V6l5.300 3.500V11L9.200 9.500v3l1.500 1.200v.8L8 13.800l-2.700.7v-.8l1.500-1.200v-3L1.500 11V9.500L6.800 6V3.500c0-1 .4-2 1.200-2z',
        ),
      ],
      [
        'takeoff',
        'Take-off',
        'departure runway launch',
        path(
          'M1.5 14h13M2 8.500l2.200 2 9.300-3.600c1.200-.5.8-2.100-.8-1.700l-3.200.9-4.500-2.400-1.300.5 3 2.800-2.500.9L3 7.900z',
        ),
      ],
      [
        'helicopter',
        'Helicopter',
        'rotor chopper',
        path(
          'M2.5 3h11M8 3v2M4.500 5H9a4 4 0 014 4v1.500H7.500l-3-3zM4.500 6.500h-3M1.500 5v3M5.500 13H13M8 10.500V13M11 10.500V13M9.500 5v2.500H13',
        ),
      ],
      [
        'controltower',
        'Control tower',
        'air traffic airport atc',
        path('M6.5 14.500V8.500h3v6M5 8.500L4 5h8l-1 3.500zM4.500 14.500h7M8 5V2.500M6.500 2.500h3'),
      ],
      [
        'propeller',
        'Propeller',
        'rotor blade engine',
        circle(8, 8, 1.3) + path(blade) + turned(120, blade) + turned(240, blade),
      ],
      ['luggage', 'Luggage', 'baggage'],
      ['passport', 'Passport', 'border'],
      ['radar', 'Radar', 'surveillance'],
    ],
  ],
  [
    'Beauty and wellness',
    'cosmetics personal care spa salon',
    [
      ['lipstick', 'Lipstick', 'cosmetics makeup', path('M6 14.500V9h4v5.500zM6.500 9V5.500l3-2.500V9')],
      [
        'perfume',
        'Perfume',
        'fragrance scent bottle',
        rect(4, 7, 8, 7.5, 1.5) + path('M6.5 7V5h3v2M6 3h4v2H6zM6.500 10.500h3') + dots(12, 2.8, 13.5, 4.3, 13.6, 1.6),
      ],
      [
        'comb',
        'Comb',
        'hair salon barber',
        path('M2 4h12v3H2zM3.500 7v5.500M5.500 7v5.500M7.500 7v5.500M9.500 7v5.500M11.500 7v5.500'),
      ],
      [
        'mirror',
        'Mirror',
        'vanity reflection',
        ellipse(8, 6, 4, 4.5) + path('M8 10.500v4M6 14.500h4M6.500 4.500c.5-.8 1.200-1.200 2-1.200'),
      ],
      [
        'lotus',
        'Lotus',
        'spa wellness yoga relax',
        path(
          'M8 13c-2-1.500-3-3.500-3-5.500S6.500 4 8 2.500c1.500 1.500 3 3 3 5S10 11.500 8 13zM8 13c-3 0-5.500-1.500-6.500-5 1.500-.5 2.700-.3 3.700.3M8 13c3 0 5.500-1.500 6.500-5-1.500-.5-2.700-.3-3.700.3M3 14.500h10',
        ),
      ],
      ['scissors', 'Scissors', 'hairdresser cut'],
      ['spray', 'Spray', 'care'],
    ],
  ],
  [
    'Chemicals',
    'chemistry chemical process industry petrochemical',
    [
      [
        'benzene',
        'Benzene',
        'ring aromatic organic compound',
        path('M8 1.500l5.600 3.250v6.500L8 14.500l-5.600-3.250v-6.500zM8 4l3.400 2M11.400 10L8 12M4.600 6v4'),
      ],
      [
        'vessel',
        'Reactor vessel',
        'reactor tank batch',
        path(
          'M4 4.500h8v6a4 4 0 01-8 0zM3 4.500h10M8 2v2.500M6 2h4M4.700 14.500l1-1.600M11.300 14.500l-1-1.600M4 8H2.500M12 8h1.500',
        ),
      ],
      [
        'hazmat',
        'Hazardous',
        'danger dangerous goods adr warning',
        path('M8 1.500L14.500 8 8 14.500 1.500 8zM8 5v3.500') + dots(8, 10.8),
      ],
      [
        'element',
        'Element',
        'periodic table substance',
        rect(2.5, 2, 11, 12, 1) + path('M4.5 4.500h2M6 12V7.500h4M6 9.800h3'),
      ],
      [
        'bubbles',
        'Bubbles',
        'gas foam reaction',
        circle(5.5, 10, 3.5) + circle(11.5, 6, 2.5) + circle(11, 12.5, 1.5) + circle(6, 3.5, 1.5),
      ],
      ['beaker', 'Beaker', 'laboratory'],
      ['testtubes', 'Test tubes', 'samples'],
      ['molecule', 'Molecule', 'compound'],
      ['gascylinder', 'Gas cylinder', 'pressure'],
    ],
  ],
  [
    'Construction',
    'building site civil engineering contractor infrastructure',
    [
      [
        'hardhat',
        'Hard hat',
        'safety helmet site worker',
        path('M2.5 11a5.500 5.500 0 0111 0M1.500 11h13v2h-13zM6.500 5.800v2.700M9.500 5.800v2.700'),
      ],
      [
        'crane',
        'Crane',
        'tower crane lifting',
        path('M4 14.500V2.500h1.500v12M2.500 14.500H7M1.500 5h13M4.750 2.500l5 2.500M11.500 5v4M10.500 9h2v2h-2z'),
      ],
      [
        'cone',
        'Traffic cone',
        'roadworks safety pylon',
        path('M6.5 2.500h3l3 10h-9zM2 12.500h12v2H2zM5.500 6h5M4.400 9.500h7.200'),
      ],
      [
        'scaffold',
        'Scaffold',
        'scaffolding frame',
        path('M3 1.500v13M13 1.500v13M3 5h10M3 10h10M3 5l10 5M13 5L3 10M2 14.500h2M12 14.500h2'),
      ],
      [
        'hammer',
        'Hammer',
        'tool carpenter build',
        path('M2.5 3h8L13 5.500 11.500 7 10 5.500H2.500zM6 5.500v9h2.500v-9'),
      ],
      [
        'shovel',
        'Shovel',
        'dig spade groundwork',
        path('M8 1.500v8M6 1.500h4M5 9.500h6v2c0 1.500-1.500 3-3 3s-3-1.500-3-3z'),
      ],
      [
        'ladder',
        'Ladder',
        'climb access',
        path('M4.5 1.500v13M11.500 1.500v13M4.500 4h7M4.500 7h7M4.500 10h7M4.500 13h7'),
      ],
      [
        'roller',
        'Road roller',
        'asphalt paving compactor',
        path('M7.500 8V4H12v4M6.500 8H14v2.500M4.500 11L6.500 8') +
          circle(4.5, 11, 3) +
          circle(4.5, 11, 0.8) +
          circle(12, 12, 2),
      ],
      ['excavator', 'Excavator', 'digger earthworks'],
      ['wall', 'Brick wall', 'masonry'],
      ['ruler', 'Ruler', 'measure'],
    ],
  ],
  [
    'Consultancy',
    'consulting advisory professional services strategy',
    [
      [
        'handshake',
        'Handshake',
        'deal agreement partnership client',
        path(
          'M1.5 5H4l2.500 1.200L8.500 5H11l1.500 1.500h2M1.500 10.500h2l3.200 2.700c.9.8 2-.3 1.300-1.200M8 12c.9.8 2.100-.3 1.300-1.200M9.300 10.800c.9.800 2.100-.3 1.300-1.200L8.500 8 7.300 9c-1 .7-2.100-.5-1.200-1.400l2.400-2.600M11.500 10.500l3-.5',
        ),
      ],
      [
        'presentation',
        'Presentation',
        'pitch board workshop',
        path('M2 2.500h12M3 2.500V10h10V2.500M8 10v2M5.500 14.500L8 12l2.500 2.500M5.500 7.500l2-2L9 7l2-2'),
      ],
      [
        'slides',
        'Slide deck',
        'deck powerpoint proposal',
        path('M4 4.500h10.500v8H4zM1.500 10.500v-8H12M8 6.500l3 2-3 2z'),
      ],
      [
        'rook',
        'Strategy',
        'chess rook plan tactics',
        path(
          'M4 2.500h1.500V4H7V2.500h2V4h1.500V2.500H12V6l-1.500 1v4l1.500 1.500V14H4v-1.500L5.500 11V7L4 6zM5.500 7h5M5.500 11h5',
        ),
      ],
      [
        'quadrant',
        'Quadrant',
        'matrix positioning two by two',
        path('M2 2h12v12H2zM8 2v12M2 8h12') + circle(11, 5, 1.3),
      ],
      ['stairs', 'Maturity steps', 'stairs levels growth roadmap', path('M1.5 14H5v-3.500h3.500V7H12V3.500h2.500')],
      [
        'dialogue',
        'Dialogue',
        'interview conversation discussion',
        path('M1.5 2.500h8V8H5l-2 2V8H1.500zM11.500 6.500h3V12H13v2l-2-2H7v-2'),
      ],
      [
        'assessment',
        'Assessment',
        'audit review scorecard',
        path('M3.5 3h9v11.500h-9zM6 1.500h4V4H6zM6 12V9.500M8 12V7M10 12V8.500'),
      ],
      [
        'advisor',
        'Advisor',
        'consultant expert',
        circle(8, 4.5, 2.5) + path('M2.5 14.500c.4-3 2.300-5 5.500-5s5.100 2 5.500 5M8 9.500l-1 1.500 1 3 1-3z'),
      ],
      [
        'timesheet',
        'Timesheet',
        'hours billing',
        path('M10.5 6V2.500H2v11h4.500M4.500 5.500H8M4.500 8.500h2M11 8.500v2l1.500 1') + circle(11, 10.5, 3.5),
      ],
      ['briefcase', 'Briefcase', 'business'],
      ['bulb', 'Insight', 'idea'],
      ['target', 'Objective', 'goal'],
    ],
  ],
  [
    'Consumer',
    'consumer goods products household fmcg',
    [
      ['shoppingbag', 'Shopping bag', 'purchase buy', path('M3 5h10l1 9.500H2zM5.500 7.500v-3a2.500 2.500 0 015 0v3')],
      [
        'basket',
        'Basket',
        'groceries shopping',
        path('M1.5 6.500h13L13 14H3zM5 6.500L7 2M11 6.500L9 2M5.500 9v2.500M8 9v2.500M10.500 9v2.500'),
      ],
      [
        'gift',
        'Gift',
        'present loyalty reward',
        path(
          'M2 5.500h12v3H2zM3 8.500V14h10V8.500M8 5.500V14M8 5.500C5.500 5.500 4.500 4.500 4.500 3.500 4.500 2 7 2 8 5.500zM8 5.500c2.500 0 3.500-1 3.500-2C11.500 2 9 2 8 5.500z',
        ),
      ],
      [
        'sofa',
        'Sofa',
        'furniture home living',
        path(
          'M3.5 8V5.500A1.500 1.500 0 015 4h6a1.500 1.500 0 011.500 1.500V8M1.500 8.500a1 1 0 012 0v2h9v-2a1 1 0 012 0v4h-13zM3.500 12.500V14M12.500 12.500V14',
        ),
      ],
      [
        'washer',
        'Washing machine',
        'appliance white goods laundry',
        rect(2.5, 1.5, 11, 13, 1.5) + circle(8, 9, 3.2) + path('M2.5 4.500h11') + dots(5, 3, 7, 3),
      ],
      [
        'fridge',
        'Fridge',
        'refrigerator appliance kitchen',
        rect(3.5, 1.5, 9, 13, 1.5) + path('M3.5 6h9M5.500 3.500v1M5.500 8v2.500'),
      ],
      [
        'headphones',
        'Headphones',
        'audio electronics music',
        path('M2.5 12V8a5.500 5.500 0 0111 0v4M2.500 9.500h2V14h-2zM11.500 9.500h2V14h-2z'),
      ],
      [
        'coupon',
        'Coupon',
        'voucher discount offer',
        path(ticketEdge + 'M6 10.500l4-5') + circle(6, 6, 0.8) + circle(10, 10, 0.8),
      ],
      ['cart', 'Cart', 'shopping'],
      ['tv', 'Television', 'electronics'],
      ['thumbsup', 'Like', 'satisfaction review'],
    ],
  ],
  [
    'Defense',
    'defence military armed forces army navy air force security',
    [
      [
        'tank',
        'Tank',
        'armour armored vehicle army',
        rect(1.5, 10, 13, 4, 2) +
          path('M3.5 10V8h9v2M5.500 8V5.500h4V8M9.500 6.500h5') +
          dots(4.5, 12, 8, 12, 11.5, 12),
      ],
      [
        'jet',
        'Fighter jet',
        'aircraft air force',
        path(
          'M8 1.500L9.200 6l5.300 4v1.500L9.200 10l-.4 2.500 1.700 1.200v.8h-5v-.8l1.700-1.200L6.800 10l-5.300 1.500V10l5.300-4z',
        ),
      ],
      [
        'warship',
        'Warship',
        'navy frigate vessel',
        path('M1.5 10.500h13l-2 3.500h-9zM4.500 10.500V8h6v2.500M6.500 8V5.500H9V8M7.750 5.500V3M10.500 9h3'),
      ],
      [
        'submarine',
        'Submarine',
        'navy underwater',
        rect(2.5, 8, 12, 5, 2.5) +
          path('M6.5 8V5.500h3V8M8 5.500V3h2M1.500 8.500v4') +
          dots(6, 10.5, 9, 10.5, 12, 10.5),
      ],
      [
        'radar',
        'Radar',
        'detection surveillance sweep',
        circle(8, 8, 6.2) + circle(8, 8, 3) + path('M8 8l4.400-4.400') + dots(5.5, 10.5),
      ],
      [
        'drone',
        'Drone',
        'uav unmanned quadcopter',
        circle(3.5, 4, 1.8) +
          circle(12.5, 4, 1.8) +
          circle(3.5, 12, 1.8) +
          circle(12.5, 12, 1.8) +
          rect(6, 6.5, 4, 3, 1) +
          path('M4.800 5.300L6.300 6.700M11.200 5.300L9.700 6.700M4.800 10.700l1.500-1.400M11.200 10.700L9.700 9.300'),
      ],
      [
        'crosshair',
        'Crosshair',
        'aim targeting sight',
        circle(8, 8, 5) + path('M8 1.500v4M8 10.500v4M1.500 8h4M10.500 8h4'),
      ],
      ['rank', 'Rank', 'chevrons insignia sergeant', path('M3 5l5-3 5 3M3 9l5-3 5 3M3 13l5-3 5 3')],
      [
        'medal',
        'Medal',
        'decoration honour award',
        circle(8, 10.5, 4) + circle(8, 10.5, 1.5) + path('M5 1.500l2.200 5.100M11 1.500L8.800 6.600M5 1.500h6'),
      ],
      [
        'helmet',
        'Helmet',
        'soldier combat protection',
        path('M2.5 10a5.500 5.500 0 0111 0v1.500h-11zM1.500 11.500h13M5 11.500v2.500'),
      ],
      [
        'binoculars',
        'Binoculars',
        'reconnaissance observe scout',
        path('M2 12.500V8l1.500-4.500h2L6.500 8v4.500zM9.500 12.500V8l1-4.500h2L14 8v4.500zM6.500 8.500h3'),
      ],
      [
        'fortress',
        'Fortress',
        'base castle stronghold',
        path('M2 14V3h2.500v2H7V3h2v2h2.500V3H14v11zM6.500 14v-3.500a1.500 1.500 0 013 0V14'),
      ],
      ['shield', 'Shield', 'protection'],
      ['satellite', 'Satellite', 'intelligence'],
      ['map', 'Map', 'operations theatre'],
    ],
  ],
  [
    'Education',
    'school teaching learning training pupils students',
    [
      [
        'school',
        'School',
        'building primary secondary',
        path('M1.5 14h13M2.500 14V8L8 4.500 13.500 8v6M8 4.500V2h2.500M6.500 14v-3h3v3') + circle(8, 8, 1),
      ],
      [
        'blackboard',
        'Blackboard',
        'chalkboard class lesson',
        path('M1.5 2.500h13V11h-13zM4 5.500h5M4 8h3M5 14l1.500-3M11 14l-1.500-3'),
      ],
      [
        'backpack',
        'Backpack',
        'school bag pupil',
        path(
          'M3.5 8a4.500 4.500 0 019 0v6.500h-9zM6.500 3.800V3a1.500 1.500 0 013 0v.8M5.500 10.500h5v4h-5zM6.500 7.500h3',
        ),
      ],
      [
        'blocks',
        'Blocks',
        'kindergarten preschool play',
        path('M2 8h5.500v6H2zM8.500 8H14v6H8.500zM5.250 2h5.500v6h-5.500zM4 11h1.500M10.500 11h1.500M7.250 5h1.500'),
      ],
      [
        'abacus',
        'Abacus',
        'counting arithmetic maths',
        path('M2.5 2v12M13.500 2v12M2.500 5h11M2.500 8h11M2.500 11h11') +
          circle(5, 5, 1.2) +
          circle(7.4, 5, 1.2) +
          circle(11, 8, 1.2) +
          circle(6, 11, 1.2) +
          circle(8.4, 11, 1.2) +
          circle(10.8, 11, 1.2),
      ],
      [
        'apple',
        'Apple',
        'teacher',
        path(
          'M8 5c-1-1-2.500-1.200-3.500-.5C3 5.500 2.500 7.500 3 9.500c.5 2 1.800 4.500 3.200 4.500.8 0 1-.5 1.800-.5s1 .5 1.800.5c1.400 0 2.700-2.500 3.200-4.500.5-2 0-4-1.500-5C10.500 3.800 9 4 8 5zM8 5c0-1.500.5-2.500 2-3.500',
        ),
      ],
      [
        'timetable',
        'Timetable',
        'schedule lessons roster',
        path('M2 3h12v10.500H2zM2 6h12M6 6v7.500M10 6v7.500M2 9.750h12'),
      ],
      [
        'reader',
        'Reader',
        'reading student literacy',
        circle(8, 3.5, 2) +
          path(
            'M1.5 8c2.500-1 4.500-.5 6.500 1 2-1.500 4-2 6.500-1v5.500c-2.500-1-4.500-.5-6.500 1-2-1.500-4-2-6.500-1zM8 9v5.500',
          ),
      ],
      [
        'elearning',
        'E-learning',
        'online course video lesson',
        path('M3 3h10v7.500H3zM1.500 13h13M6.500 5v3.500l3-1.750z'),
      ],
      ['grade', 'Grade', 'mark exam result', path('M3.5 1.500h9v13h-9zM6 10l2-5 2 5M6.700 8.500h2.600M6 12.500h4')],
      ['mortarboard', 'Graduation', 'degree'],
      ['edit', 'Pencil', 'writing'],
    ],
  ],
  [
    'Electronics and semiconductors',
    'electronic components chips hardware fab',
    [
      [
        'wafer',
        'Wafer',
        'silicon fab die',
        circle(8, 8, 6.2) +
          path('M4.5 3v10M8 1.800v12.400M11.500 3v10M2.700 5.500h10.600M1.800 8h12.400M2.700 10.500h10.600'),
      ],
      ['resistor', 'Resistor', 'component ohm', path('M1.5 8H4l1-2.500 2 5 2-5 2 5L12 8h2.500')],
      ['capacitor', 'Capacitor', 'component farad', path('M1.5 8h5M9.500 8h5M6.500 3.500v9M9.500 3.500v9')],
      [
        'transistor',
        'Transistor',
        'component switch',
        circle(8.5, 8, 5.5) + path('M1.5 8h5M6.500 5v6M6.500 6.500L11 4V1.500M6.500 9.500L11 12v2.500'),
      ],
      [
        'led',
        'LED',
        'light diode lamp',
        path(
          'M5.5 9.500V6a2.500 2.500 0 015 0v3.500zM4.500 9.500h7M6.500 9.500v5M9.500 9.500V13M12.500 3L14 1.500M13 5.500h1.500',
        ),
      ],
      ['diode', 'Diode', 'component rectifier', path('M1.5 8h4M10.500 8h4M5.500 4.500v7l5-3.500zM10.500 4.500v7')],
      ['chip', 'Chip', 'processor integrated circuit'],
      ['circuit', 'Circuit board', 'pcb'],
      ['battery', 'Battery', 'cell'],
    ],
  ],
  [
    'Energy and renewables',
    'power electricity generation renewable wind solar nuclear',
    [
      [
        'windturbine',
        'Wind turbine',
        'wind farm renewable',
        circle(8, 7, 1) + path('M8 8v6.500M6 14.500h4M8 6V1.500M8.900 7.500l4.300 2.500M7.100 7.500L2.800 10'),
      ],
      [
        'solarpanel',
        'Solar panel',
        'photovoltaic pv renewable',
        path('M3.5 3h9l2 8h-13zM6.500 3l-1 8M9.500 3l1 8M2.500 7h11M8 11v3M5.500 14h5'),
      ],
      ['battery', 'Battery', 'storage charge', path('M1.5 5h11v6h-11zM12.500 7h2v2h-2M4 7v2M6.500 7v2M9 7v2')],
      [
        'coolingtower',
        'Cooling tower',
        'power plant nuclear',
        path(
          'M4 14.500c0-4 1.500-5 1.500-8L5 5h6l-.5 1.500c0 3 1.500 4 1.500 8zM5.500 3c.8-1.200 1.700-1.200 2.500 0s1.700 1.200 2.500 0',
        ),
      ],
      [
        'radiation',
        'Radiation',
        'nuclear radioactive',
        circle(8, 8, 1.2) +
          path(
            'M6.7 10.250L4.900 13.370A6.200 6.200 0 0011.100 13.370L9.300 10.250A2.600 2.600 0 016.700 10.250zM10.600 8H14.200A6.200 6.200 0 0011.100 2.630L9.300 5.750A2.600 2.600 0 0110.600 8zM6.700 5.750L4.900 2.630A6.200 6.200 0 001.800 8H5.400A2.600 2.600 0 016.700 5.750z',
          ),
      ],
      ['sun', 'Sun', 'solar'],
      ['zap', 'Electricity', 'power'],
      ['pylon', 'Pylon', 'grid transmission'],
      ['substation', 'Substation', 'transformer'],
      ['evcharge', 'Charging station', 'electric'],
      ['flame', 'Flame', 'gas heat'],
    ],
  ],
  [
    'Environment',
    'ecology nature climate sustainability conservation',
    [
      [
        'oak',
        'Tree',
        'nature forest park',
        circle(8, 6, 4.5) + path('M8 14.500V7M8 10.500L5.800 8.300M8 9l1.800-1.800M5.500 14.500h5'),
      ],
      [
        'seedling',
        'Seedling',
        'sprout growth plant',
        path(
          'M8 14.500v-7M8 9.500C8 6.500 6 5 2.500 5c0 3 2 4.500 5.500 4.500zM8 7.500C8 4.500 10 3 13.500 3c0 3-2 4.500-5.500 4.500zM5 14.500h6',
        ),
      ],
      [
        'ecoglobe',
        'Green planet',
        'earth climate sustainable',
        circle(8, 8, 6.2) + path('M5 11c0-3.500 2-5.500 6-6 0 3.500-2 6-5 5.500M5 11l3-3'),
      ],
      ['leaf', 'Leaf', 'green sustainable'],
      ['recycle', 'Recycle', 'circular'],
      ['drop', 'Drop', 'water'],
      ['terrain', 'Mountains', 'landscape'],
      ['windturbine', 'Wind turbine', 'renewable'],
    ],
  ],
  [
    'Events',
    'conference exhibition festival party venue',
    [
      [
        'balloon',
        'Balloon',
        'party celebration',
        ellipse(8, 6, 4, 4.5) + path('M7.3 10.500h1.400L8 11.500zM8 11.500c0 1.500-1.500 1.500-1.500 3'),
      ],
      [
        'fireworks',
        'Fireworks',
        'celebration festival show',
        path('M8 2v2M8 8v6.500M4.500 2.500L6 4M11.500 2.500L10 4M3 6h2M11 6h2M4.500 9.500L6 8M11.500 9.500L10 8'),
      ],
      ['chair', 'Chair', 'seat seating venue', path('M4.5 1.500v13M4.500 8.500h7v6M4.500 11.500h7')],
      [
        'bunting',
        'Bunting',
        'flags decoration fair',
        path('M1.5 3c4 2.500 9 2.500 13 0M3.500 4.200L4 7.700l2-2.700M7 5l1 3.500L9 5M10 5l2 2.700.5-3.500'),
      ],
      ['stage', 'Stage', 'show performance'],
      ['ticket', 'Ticket', 'admission'],
      ['lanyard', 'Lanyard', 'badge delegate'],
      ['mic', 'Microphone', 'speaker'],
      ['calendar', 'Calendar', 'date'],
    ],
  ],
  [
    'Facilities',
    'facility management building services maintenance cleaning',
    [
      [
        'fan',
        'Fan',
        'ventilation hvac air',
        circle(8, 8, 1.2) + path(leafBlade) + turned(90, leafBlade) + turned(180, leafBlade) + turned(270, leafBlade),
      ],
      [
        'aircon',
        'Air conditioning',
        'hvac cooling climate',
        rect(1.5, 3, 13, 6, 1.5) + path('M3.5 7h9M4.500 11v2M8 11v3M11.500 11v2') + dots(12, 5),
      ],
      [
        'broom',
        'Broom',
        'cleaning sweep janitor',
        path('M13.5 1.500L8.500 7.500M6 6l4 4-2.500 4.500h-6l1.500-6zM4 11l-1 3.500M6.500 12l-1.500 2.500'),
      ],
      [
        'spray',
        'Spray bottle',
        'cleaning disinfect',
        path(
          'M5 14.500v-6l1.500-2h3l1.500 2v6zM6.500 6.500V4H10v2.500M6.500 4L5 2.500h5.500M10 4.500h1.500l.5 1.500M5 11h6',
        ) + dots(13.5, 2.5, 13.5, 4.8),
      ],
      [
        'desk',
        'Desk',
        'workplace office furniture',
        path('M1.500 5h13M2.500 5v9M13.500 5v9M9 5v5h4.500M9 7.500h4.500'),
      ],
      ['elevator', 'Elevator', 'lift'],
      ['radiator', 'Radiator', 'heating'],
      ['wrench', 'Maintenance', 'repair'],
      ['cctv', 'Security camera', 'surveillance'],
      ['door', 'Door', 'access'],
    ],
  ],
  [
    'Fashion and textiles',
    'apparel clothing garment textile jewellery',
    [
      [
        'tshirt',
        'T-shirt',
        'clothing apparel garment',
        path('M5.5 2L1.500 4.500l1.500 3 2-1V14h6V6.500l2 1 1.500-3L10.500 2a2.500 2.500 0 01-5 0z'),
      ],
      [
        'dress',
        'Dress',
        'clothing fashion',
        path('M6 1.500V4L5 6l1.500 2-3 6.500h9L9.500 8 11 6l-1-2V1.500M6 4c1 1 3 1 4 0'),
      ],
      [
        'hanger',
        'Hanger',
        'wardrobe clothes',
        path('M8 5.500v-1A1.500 1.500 0 106.500 3M8 5.500l6.500 5V12h-13v-1.500z'),
      ],
      [
        'scissors',
        'Scissors',
        'cut tailor',
        circle(4, 4.5, 2) + circle(4, 11.5, 2) + path('M5.7 5.600L14 12M5.700 10.400L14 4'),
      ],
      [
        'thread',
        'Thread',
        'spool sewing yarn',
        path('M4 2h8v2.500H4zM4 11.500h8V14H4zM5 4.500v7M11 4.500v7M5 6.500L11 8M5 9l6 1.500'),
      ],
      [
        'shoe',
        'Shoe',
        'footwear sneaker',
        path(
          'M1.5 12.500v-6l3 .5L6 5l2.500 3.500 4.500 1c1 .3 1.500 1 1.500 3zM1.500 10.500H14M7 6.500l-1 .8M8 8l-1 .8',
        ),
      ],
      [
        'glasses',
        'Glasses',
        'eyewear optical',
        circle(4.5, 9.5, 2.8) +
          circle(11.5, 9.5, 2.8) +
          path('M7.300 9c.4-.5 1-.5 1.400 0M1.800 9L3 4.500M14.200 9L13 4.500'),
      ],
      [
        'ring',
        'Ring',
        'jewellery jewelry diamond',
        circle(8, 10, 4.5) + path('M6.5 5.800L5.500 3.500 8 1.500l2.500 2-1 2.300'),
      ],
      ['gem', 'Gem', 'jewel'],
      ['shoppingbag', 'Shopping bag', 'boutique'],
    ],
  ],
  [
    'Finance and banking',
    'bank financial services fintech investment capital markets accounting',
    [
      [
        'institution',
        'Bank',
        'institution pillars treasury',
        path('M1.5 6L8 2l6.500 4zM3.500 6v6M6.500 6v6M9.500 6v6M12.500 6v6M1.500 12h13M1.500 14h13'),
      ],
      [
        'vault',
        'Vault',
        'safe deposit',
        rect(2, 2, 12, 11, 1) +
          circle(8, 7.5, 2.8) +
          path('M8 4.700V6M8 9v1.300M5.200 7.500h1.300M9.500 7.500h1.300M4 13v1.500M12 13v1.500'),
      ],
      [
        'piggybank',
        'Piggy bank',
        'savings',
        ellipse(7.5, 8.5, 5, 3.8) +
          path(
            'M12.300 7.500h2.200v2.500h-1.800M5 11.800V14M10 11.800V14M5 5l-.5-2 2.200 1.200M6.800 6.200h2.400M2.500 8.500C1.200 8.500 1.200 7 2.300 7',
          ) +
          dots(10.6, 7.6),
      ],
      [
        'wallet',
        'Wallet',
        'payment purse',
        path(
          'M2 4.500h10.500A1.500 1.500 0 0114 6v6.500a1.500 1.500 0 01-1.500 1.500h-9A1.500 1.500 0 012 12.500zM2 4.500l8-2.500v2.500M10.500 8H14v3h-3.500z',
        ),
      ],
      ['banknote', 'Banknote', 'cash money bill', path('M1.5 4h13v8h-13z') + circle(8, 8, 2) + dots(4, 8, 12, 8)],
      [
        'candles',
        'Candlestick chart',
        'trading stocks market',
        path(
          'M4 2v3M4 10v3M2.500 5h3v5h-3zM8 4v2.500M8 10.500v3M6.500 6.500h3v4h-3zM12 1.500v2M12 8v3M10.500 3.500h3V8h-3z',
        ),
      ],
      ['percent', 'Percent', 'interest rate', circle(4.5, 4.5, 2) + circle(11.5, 11.5, 2) + path('M12.5 3.500l-9 9')],
      [
        'calculator',
        'Calculator',
        'accounting compute',
        rect(3, 1.5, 10, 13, 1.5) + path('M5 4h6v2.500H5z') + dots(5.5, 9, 8, 9, 10.5, 9, 5.5, 12, 8, 12, 10.5, 12),
      ],
      [
        'blockchain',
        'Blockchain',
        'ledger crypto distributed',
        path('M1.5 3h4v4h-4zM6 9h4v4H6zM10.500 3h4v4h-4zM3.500 7v4H6M10 11h2.500V7'),
      ],
      ['coin', 'Coin', 'money'],
      ['card', 'Card', 'payment'],
      ['receipt', 'Receipt', 'invoice'],
      ['trend', 'Trend', 'growth'],
    ],
  ],
  [
    'Food and beverage',
    'restaurant catering food drink horeca',
    [
      [
        'cutlery',
        'Cutlery',
        'restaurant dining fork knife',
        path('M4 2v3.500a1.500 1.500 0 003 0V2M5.500 2v12.500M11.500 14.500V2c-1.500 1.200-2 3.500-2 6.500h2'),
      ],
      [
        'chefhat',
        'Chef hat',
        'kitchen cook',
        path(
          'M4.5 10.500a3 3 0 01-.6-5.900 4.200 4.200 0 018.200 0 3 3 0 01-.6 5.900zM4.500 10.500V14h7v-3.500M4.500 12h7',
        ),
      ],
      ['bottle', 'Bottle', 'drink beverage', path('M6.5 1.500h3M7 1.500v3l-2 3v7h6v-7l-2-3v-3M5 10h6')],
      [
        'mug',
        'Mug',
        'coffee tea cup',
        path(
          'M2.5 4.500H11V11a2.500 2.500 0 01-2.500 2.500H5A2.500 2.500 0 012.500 11zM11 6h1.500a2 2 0 010 4H11M5 1.500V3M8 1.500V3',
        ),
      ],
      [
        'wineglass',
        'Wine glass',
        'wine bar drink',
        path('M4.5 2h7c0 4-1 6-3.500 6S4.500 6 4.500 2zM8 8v6M5.500 14h5M4.800 4.500h6.400'),
      ],
      [
        'pizza',
        'Pizza',
        'fast food slice',
        path('M2 3.500c4-2 8-2 12 0L8 14.500zM3 5.500c3.500-1.500 6.500-1.500 10 0') + dots(6.5, 7, 9.5, 7.5, 8, 10.5),
      ],
      [
        'cake',
        'Cake',
        'bakery pastry birthday',
        path(
          'M2.5 14V9.500h11V14M2.500 11.500c1.500 1 2.500 1 3.700 0s2.400-1 3.600 0 2.200 1 3.700 0M5 9.500V7M8 9.500V7M11 9.500V7M1.500 14h13',
        ) + dots(5, 5, 8, 5, 11, 5),
      ],
      [
        'carrot',
        'Carrot',
        'vegetable fresh produce',
        path(
          'M9.5 6.500c1.500 1.500 0 3-1.500 4.500L2.500 14l3-5.500C7 7 8 5 9.500 6.500zM10 6l2-3M10 6l4-1M10 6l3.500 1.500M6 9.500l1 1M5 11.500l.8.8',
        ),
      ],
      ['apple', 'Apple', 'fruit'],
      ['fish', 'Fish', 'seafood'],
      ['wheat', 'Wheat', 'grain bread'],
      ['egg', 'Egg', 'dairy'],
    ],
  ],
  [
    'Forestry and wood',
    'forest timber lumber paper pulp',
    [
      [
        'pine',
        'Pine',
        'conifer forest tree',
        path('M8 1.500L11.500 6H10l3 4h-2l2.500 3.500h-11L5 10H3l3-4H4.500zM8 13.500v1'),
      ],
      [
        'log',
        'Log',
        'trunk timber wood',
        ellipse(4.5, 8, 2.5, 4) +
          ellipse(4.5, 8, 0.9, 1.5) +
          path('M4.5 4H12c1.400 0 2.500 1.800 2.500 4s-1.100 4-2.500 4H4.500M9 7h3M8.500 9.500h2'),
      ],
      ['axe', 'Axe', 'felling chop', path('M3 14l7-9M8.500 3.500l2-2c2 .5 3.500 2 4 4l-2 2c-1-1.500-2.500-3-4-4z')],
      [
        'saw',
        'Saw',
        'sawmill cut',
        rect(10, 3.5, 4.5, 8.5, 1.5) +
          path(
            'M10 5L1.500 7.500V11H10M1.500 11l1 1.500 1-1.500 1 1.500 1-1.500 1 1.500 1-1.500 1 1.500 1-1.500M11.500 6.500v2.500H13V6.500z',
          ),
      ],
      [
        'planks',
        'Timber',
        'planks lumber boards',
        path('M1.5 10.500h13v3h-13zM3 7.500h10v3H3zM4.500 4.500h7v3h-7zM6 6h1M9 9h1.500M4 12h2'),
      ],
      ['oak', 'Tree', 'forest'],
      ['leaf', 'Leaf', 'foliage'],
    ],
  ],
  [
    'Gaming',
    'games video games esports entertainment',
    [
      [
        'gamepad',
        'Gamepad',
        'controller console',
        path(
          'M4.5 4.500h7a3.300 3.300 0 013.200 4.200l-.7 2.700a1.700 1.700 0 01-3.100.4L10 10.500H6l-.9 1.300a1.700 1.700 0 01-3.100-.4l-.7-2.700A3.300 3.300 0 014.500 4.500zM4.300 7.500h2.200M5.400 6.400v2.200',
        ) + dots(10, 8.2, 11.8, 6.8),
      ],
      [
        'joystick',
        'Joystick',
        'arcade control',
        path('M2.5 11h11v3h-11zM8 11V5.800M4.500 12.500H6') + circle(8, 4, 1.8),
      ],
      [
        'vrheadset',
        'VR headset',
        'virtual reality goggles',
        path('M1.5 5.500a1 1 0 011-1h11a1 1 0 011 1V11a1 1 0 01-1 1h-3L9 10H7l-1.500 2h-3a1 1 0 01-1-1z'),
      ],
      [
        'ghost',
        'Ghost',
        'character arcade',
        path('M3 14V7.500a5 5 0 0110 0V14l-1.700-1.500L9.700 14 8 12.500 6.300 14l-1.600-1.500z') +
          dots(6.2, 7.5, 9.8, 7.5),
      ],
      ['dice', 'Dice', 'chance board game random', rect(2, 2, 12, 12, 2) + dots(5, 5, 11, 5, 8, 8, 5, 11, 11, 11)],
      [
        'playingcards',
        'Playing cards',
        'card game casino',
        path('M5.5 2.500H13V13H5.500zM5.500 4.500l-3 1 2 8.500 3.500-1M9.250 5.500L11 7.750 9.250 10 7.500 7.750z'),
      ],
      [
        'sword',
        'Sword',
        'fantasy weapon role-playing',
        path('M13.5 2.500h-3l-6 6 3 3 6-6zM3 7.500L8.500 13M4.500 11.500l-2 2'),
      ],
      ['trophy', 'Trophy', 'winner'],
      ['headphones', 'Headset', 'audio'],
    ],
  ],
  [
    'GIS',
    'geographic information system geo spatial mapping cartography geodata',
    [
      [
        'mapmarker',
        'Map marker',
        'location place point',
        path(
          'M8 9.500S5 6.800 5 4.500a3 3 0 016 0c0 2.300-3 5-3 5zM4.500 9L2 10.500v4L6 13l4 1.500 4-1.500v-4L11.500 9M6 13v-2M10 14.500v-2.500',
        ) + circle(8, 4.5, 1),
      ],
      [
        'graticule',
        'Graticule',
        'latitude longitude projection grid',
        circle(8, 8, 6.2) + ellipse(8, 8, 3, 6.2) + path('M1.8 8h12.400M3.200 4.500h9.600M3.200 11.500h9.600'),
      ],
      [
        'polygon',
        'Polygon',
        'area feature geometry vector',
        path(
          'M4.3 4.700l4.500-1.900M10.500 3.300l2 3.300M12.600 8.400l-2.200 3.800M9 12.800l-4-1M3.900 10.500l-.3-4.500',
        ) +
          circle(3.5, 5, 1) +
          circle(9.7, 2.5, 1) +
          circle(13, 7.5, 1) +
          circle(10, 13, 1) +
          circle(4, 11.5, 1),
      ],
      [
        'raster',
        'Raster',
        'grid cells imagery pixels',
        path('M2 2h12v12H2zM6 2v12M10 2v12M2 6h12M2 10h12') + fill('M6 2h4v4H6zM2 6h4v4H2zM10 10h4v4h-4z', 0.45),
      ],
      [
        'contours',
        'Contours',
        'elevation isolines relief',
        path(
          'M8 2c3.500 0 6 2 6 5.500S12 14 7.500 14 2 11.500 2 8s2.500-6 6-6zM8 5c1.800 0 3 1 3 2.700S10 11 7.800 11 5 9.700 5 8s1.200-3 3-3z',
        ) + dots(8, 8),
      ],
      [
        'terrain',
        'Terrain',
        'mountains elevation landscape',
        path('M1.5 13.500l4.500-8 3 5 2-3 3.500 6zM4.500 8.200l1.500 1 1.500-1'),
      ],
      [
        'scalebar',
        'Scale bar',
        'distance map scale',
        path('M1.5 10V7M14.500 10V7M1.500 10h13M8 10V8M4.750 10V9M11.250 10V9'),
      ],
      ['northarrow', 'North arrow', 'orientation bearing', path('M8 1.500l4 12-4-2.500-4 2.500zM8 1.500V11')],
      [
        'locate',
        'Locate',
        'gps position gnss',
        circle(8, 8, 4.2) + path('M8 1.500v2.300M8 12.200v2.300M1.500 8h2.300M12.200 8h2.300') + dots(8, 8),
      ],
      [
        'geofence',
        'Geofence',
        'boundary zone perimeter',
        '<circle cx="8" cy="8" r="6.2" stroke-dasharray="2 2.330"/>' +
          path('M8 11.500S5.500 9 5.500 7a2.500 2.500 0 015 0c0 2-2.500 4.500-2.500 4.500z') +
          dots(8, 7),
      ],
      [
        'parcels',
        'Parcels',
        'cadastre land registry lots',
        path('M2 2h12v12H2zM2 7h6.500M8.500 2v12M8.500 10H14M5 7v7'),
      ],
      ['map', 'Map', 'geography'],
      ['layers', 'Layers', 'map layers'],
      ['pin', 'Pin', 'location'],
      ['compass', 'Compass', 'direction'],
      ['globe', 'Globe', 'earth'],
      ['satellite', 'Satellite', 'remote sensing'],
      ['route', 'Route', 'path'],
    ],
  ],
  [
    'Government',
    'state national administration parliament ministry policy',
    [
      [
        'capitol',
        'Capitol',
        'parliament congress seat of government',
        path(
          'M1.5 14h13M2.500 14V9.500h11V14M5 9.500a3 3 0 016 0M8 6.500V2h2M5.500 11.500V14M8 11.500V14M10.500 11.500V14',
        ),
      ],
      ['institution', 'Institution', 'ministry agency authority'],
      [
        'ballot',
        'Ballot',
        'vote election referendum',
        path('M2 8h12v6H2zM5.500 8V2.500h5V8M5.500 10.500h5M7 5.500l1 1 1.500-2'),
      ],
      [
        'podium',
        'Podium',
        'speech address minister',
        circle(8, 3, 1.6) + path('M2.500 6.500h11l-1.500 3h-8zM5 9.500v5M11 9.500v5M3.500 14.500h9'),
      ],
      [
        'hemicycle',
        'Hemicycle',
        'parliament seats chamber',
        path('M2 12a6 6 0 0112 0M4.500 12a3.500 3.500 0 017 0M7 12a1 1 0 012 0M1.500 14h13'),
      ],
      ['crown', 'Crown', 'monarchy royal kingdom', path('M2.5 12l-1-7L5 8l3-4.500L11 8l3.500-3-1 7zM2.500 14h11')],
      [
        'scroll',
        'Act',
        'scroll law decree legislation',
        path(
          'M4 11V2.500h8.500V12a1.500 1.500 0 01-3 0v-1H2v1a1.500 1.500 0 001.500 1.500H11M6.500 5.500H10M6.500 8H10',
        ),
      ],
      [
        'taxform',
        'Tax form',
        'tax revenue return',
        path('M3.5 1.500h9v13h-9zM6 10.500l4-5') + circle(6.3, 6, 0.9) + circle(9.7, 10, 0.9),
      ],
      [
        'embassy',
        'Embassy',
        'diplomacy foreign affairs',
        path(
          'M2.5 14V7h8v7M1.500 14h13M4.500 9.500h1M7.500 9.500h1M5.500 14v-2h2v2M12.500 14V2.500M12.500 3h-4l1 1.500-1 1.500h4',
        ),
      ],
      ['flag', 'Flag', 'nation'],
      ['balance', 'Justice', 'law'],
      ['passport', 'Passport', 'citizen'],
    ],
  ],
  [
    'Healthcare',
    'health care medical hospital clinic patient medicine',
    [
      ['pulse', 'Pulse', 'heartbeat ecg vital signs', path('M1.5 8h3L6 4l3 8 1.500-4h4')],
      [
        'stethoscope',
        'Stethoscope',
        'doctor physician examination',
        path('M3.5 2v4.500a3 3 0 006 0V2M6.500 9.500v1a3.200 3.200 0 006.400 0V9') + circle(12.9, 7.5, 1.5),
      ],
      [
        'pill',
        'Pill',
        'medication drug capsule',
        '<rect x="2" y="5.250" width="12" height="5.500" rx="2.750" transform="rotate(-45 8 8)"/>' +
          path('M6.050 6.050l3.900 3.900'),
      ],
      [
        'syringe',
        'Syringe',
        'injection vaccine',
        path('M9.5 3.500l3 3L7 12 4 9zM11 5l2-2M11.500 1.500l3 3M5.500 10.500L2 14M7.500 5.500L9 7'),
      ],
      [
        'hospital',
        'Hospital',
        'clinic building care',
        path('M2.5 14V3h11v11M1.500 14h13M8 5v4M6 7h4M6.500 14v-2.500h3V14'),
      ],
      [
        'ambulance',
        'Ambulance',
        'emergency paramedic',
        path('M1.5 5h8v6.500h-8zM9.500 7h3l2 2.500v2h-5M3.500 8.250h4M5.500 6.250v4') +
          circle(4.5, 12, 1.3) +
          circle(11.5, 12, 1.3),
      ],
      ['firstaid', 'First aid', 'kit emergency', path('M2 5h12v8.500H2zM6 5V3h4v2M8 7.250v4M6 9.250h4')],
      [
        'bandage',
        'Bandage',
        'plaster wound',
        '<rect x="1.500" y="5.250" width="13" height="5.500" rx="2" transform="rotate(-45 8 8)"/>' +
          path('M7.620 4.500l3.880 3.880M4.500 7.620l3.880 3.880') +
          dots(8, 8),
      ],
      [
        'thermometer',
        'Thermometer',
        'temperature fever',
        path('M6.5 9.500v-6a1.500 1.500 0 013 0v6a2.500 2.500 0 11-3 0zM8 6v5.500'),
      ],
      [
        'hospitalbed',
        'Hospital bed',
        'ward inpatient admission',
        path('M1.5 3.500v10M14.500 13.500V9a2 2 0 00-2-2H7v4M1.500 11h13') + circle(4.3, 8.3, 1.5),
      ],
      [
        'tooth',
        'Tooth',
        'dental dentist',
        path(
          'M5 2.500c-2 0-3 1.500-3 3.500s1 3 1.500 5c.4 1.600.6 3 1.500 3 1 0 1-2.500 3-2.500s2 2.500 3 2.500c.9 0 1.100-1.400 1.500-3 .5-2 1.500-3 1.500-5s-1-3.500-3-3.500c-1.200 0-1.800.7-3 .7s-1.800-.7-3-.7z',
        ),
      ],
      [
        'wheelchair',
        'Wheelchair',
        'disability mobility',
        circle(7, 10.5, 3.8) + circle(6, 3, 1.3) + path('M6 5v5h4.500l2 3.500H14M6 7.500h3.500'),
      ],
      ['heart', 'Heart', 'cardiology'],
      ['cross', 'Medical cross', 'health'],
      ['dna', 'DNA', 'genetics'],
      ['microscope', 'Microscope', 'laboratory'],
    ],
  ],
  [
    'Hospitality and tourism',
    'hotel travel leisure tourism holiday',
    [
      [
        'hotel',
        'Hotel',
        'accommodation lodging',
        path('M3 14.500v-12h10v12M1.500 14.500h13M6 5v4M10 5v4M6 7h4M6.500 14.500V12h3v2.500'),
      ],
      [
        'servicebell',
        'Service bell',
        'reception concierge desk',
        path('M2.5 11.500a5.500 5.500 0 0111 0zM1.500 13.500h13M8 6V4M6.500 4h3'),
      ],
      [
        'luggage',
        'Luggage',
        'suitcase baggage travel',
        rect(3, 4.5, 10, 9, 1.5) + path('M6 4.500v-2h4v2M6 7.500V11M10 7.500V11M5 13.500v1M11 13.500v1'),
      ],
      [
        'palm',
        'Palm tree',
        'beach resort holiday',
        path(
          'M8.5 14.500c0-3-.5-5.500-1.500-8M7 6.500C5.500 5 3.500 5 2 6.500M7 6.500C6 4.500 4 3.500 2 4M7 6.500c.5-2.500 2.500-4 5-4M7 6.500c2-1.500 4.500-1.500 6.500.5M7 6.500c2 0 3.500 1 4.500 3M4 14.500h8',
        ),
      ],
      [
        'tent',
        'Tent',
        'camping outdoor',
        path('M8 3L1.500 13.500h13zM8 3l-.8-1.500M8 3l.8-1.500M8 8l-2.500 5.500M8 8l2.500 5.500'),
      ],
      [
        'cocktail',
        'Cocktail',
        'bar drink leisure',
        path('M2.5 3h11L8 9zM8 9v5M5.500 14h5M4.700 5.500h6.600M10 3l2-1.500'),
      ],
      ['hospitalbed', 'Bed', 'room night stay'],
      ['plane', 'Plane', 'flight'],
      ['cutlery', 'Restaurant', 'dining'],
      ['ticket', 'Ticket', 'booking'],
      ['passport', 'Passport', 'travel'],
    ],
  ],
  [
    'Human resources',
    'hr people personnel recruitment talent workforce',
    [
      [
        'addperson',
        'New hire',
        'recruit onboard add person',
        circle(6.5, 5.5, 2.8) + path('M1.5 14c.4-3 2.200-4.500 5-4.500 1.300 0 2.400.3 3.200 1M12 9v5M9.500 11.500h5'),
      ],
      [
        'resume',
        'Resume',
        'cv applicant candidate',
        path(
          'M3 1.500h10v13H3zM4.500 9.500c.3-1.200 1-1.800 2-1.800s1.700.6 2 1.800M10 5h1.500M10 7.500h1.500M5 12h6',
        ) + circle(6.5, 5.5, 1.5),
      ],
      [
        'meeting',
        'Meeting',
        'team round table',
        ellipse(8, 10.5, 4, 2.2) + circle(8, 4.5, 1.6) + circle(2.8, 7.5, 1.3) + circle(13.2, 7.5, 1.3),
      ],
      [
        'lanyard',
        'Lanyard',
        'staff pass employee badge',
        path('M5 1.500l3 6 3-6M6.500 7.500h3V9h-3zM4.500 9h7v5.500h-7zM6.500 12h3'),
      ],
      ['users', 'Team', 'people'],
      ['badge', 'Identity badge', 'employee'],
      ['org', 'Organisation chart', 'structure'],
      ['timesheet', 'Timesheet', 'hours'],
      ['handshake', 'Handshake', 'offer'],
    ],
  ],
  [
    'Insurance',
    'insurer cover policy risk claims underwriting',
    [
      ['umbrella', 'Umbrella', 'cover protection', path('M1.5 8a6.500 6.500 0 0113 0zM8 8v4.500a1.500 1.500 0 01-3 0')],
      [
        'lifebuoy',
        'Lifebuoy',
        'rescue life support',
        circle(8, 8, 6.2) +
          circle(8, 8, 2.6) +
          path('M3.6 3.600l2.600 2.600M9.800 9.800l2.600 2.600M12.400 3.600L9.800 6.200M6.200 9.800l-2.600 2.600'),
      ],
      [
        'homecover',
        'Home cover',
        'property insured house',
        path('M2 7.500L8 2l6 5.500M3.500 6.500V14h9V6.500M6 10l1.500 1.500 3-3.500'),
      ],
      [
        'claim',
        'Claim',
        'damage report incident',
        path('M3.5 1.500h6l3 3v10h-9zM9.500 1.500v3h3M8 7v3.500') + dots(8, 12.3),
      ],
      ['shield', 'Shield', 'protected'],
      ['contract', 'Policy', 'contract'],
      ['car', 'Car', 'motor'],
      ['heart', 'Heart', 'life health'],
    ],
  ],
  [
    'Legal',
    'law legal court justice compliance lawyers',
    [
      [
        'gavel',
        'Gavel',
        'court judge ruling',
        path('M7.5 1.500l5 5-2 2-5-5zM7.800 6.200L2.500 11.500M8 14.500h6.500M9.500 14.500v-2H13v2'),
      ],
      [
        'contract',
        'Contract',
        'agreement signature',
        path(
          'M3.5 1.500h6l3 3v10h-9zM9.500 1.500v3h3M5.500 7h5M5.500 11.500c1-2 1.500-2 2 0s1 .5 1.500-.5 1 .5 1.500.5',
        ),
      ],
      [
        'paragraph',
        'Section',
        'paragraph clause statute',
        path(
          'M10.5 4.300c0-1-1-1.800-2.500-1.800S5.500 3.300 5.500 4.500c0 2.300 5 2.200 5 4.700 0 1.100-1 1.800-2.500 1.800M5.500 11.700c0 1 1 1.800 2.500 1.800s2.500-.8 2.500-2c0-2.300-5-2.200-5-4.700C5.500 5.700 6.500 5 8 5',
        ),
      ],
      [
        'copyright',
        'Copyright',
        'intellectual property',
        circle(8, 8, 6.2) + path('M10.200 6.300a2.800 2.800 0 100 3.400'),
      ],
      ['balance', 'Scales', 'justice'],
      ['scroll', 'Statute', 'law'],
      ['stamp', 'Notary stamp', 'certify'],
      ['handcuffs', 'Handcuffs', 'criminal'],
    ],
  ],
  [
    'Logistics and postal',
    'supply chain warehouse freight shipping mail courier distribution',
    [
      [
        'forklift',
        'Forklift',
        'warehouse lift truck',
        path('M2 11.500V5h4l1.500 3.500H9v3M2 8.500h5.500M10.500 2.500v10.500h4M5.300 12.500h1.200') +
          circle(3.8, 12.5, 1.5) +
          circle(8, 12.5, 1.5),
      ],
      [
        'pallet',
        'Pallet',
        'goods load unit',
        path(
          'M1.5 10.500h13M1.500 13.500h13M2.500 10.500v3M8 10.500v3M13.500 10.500v3M3.500 10.500V5h4v5.500M7.500 10.500v-7h5v7',
        ),
      ],
      [
        'container',
        'Container',
        'shipping freight intermodal',
        path('M1.5 4h13v8.500h-13zM4 6v4.500M6.500 6v4.500M9 6v4.500M11.500 6v4.500'),
      ],
      [
        'warehouse',
        'Warehouse',
        'storage depot distribution centre',
        path('M1.5 14.500V6L8 2.500 14.500 6v8.500M4.500 14.500v-6h7v6M4.500 10.500h7M4.500 12.500h7'),
      ],
      [
        'trolley',
        'Hand truck',
        'trolley dolly carry',
        path('M3 1.500h2l2.500 10.500h6M6 4.500h6.500V10H7.200') + circle(6, 13, 1.5),
      ],
      ['weight', 'Weight', 'kilogram mass load', circle(8, 3.8, 1.6) + path('M4.5 5.500h7l2 8.500h-11z')],
      [
        'mailbox',
        'Mailbox',
        'post letter box',
        path('M1.5 8.500a3 3 0 016 0V12h-6zM4.500 5.500h7a3 3 0 013 3V12h-7M8 12v2.500M10.500 8h2V5.500'),
      ],
      [
        'parcel',
        'Parcel',
        'shipment delivery box',
        path('M2 4.500h12V14H2zM6.500 4.500V8h3V4.500M2 4.500l1.500-2.500h9l1.500 2.500'),
      ],
      [
        'postage',
        'Postage stamp',
        'mail franking',
        '<rect x="2.500" y="2.500" width="11" height="11" stroke-dasharray="1.200 1.550"/>' + path('M5 5h6v6H5z'),
      ],
      ['truck', 'Truck', 'delivery'],
      ['package', 'Package', 'box'],
      ['barcode', 'Barcode', 'scan track'],
      ['mail', 'Mail', 'letter'],
      ['cargoship', 'Cargo ship', 'sea freight'],
      ['route', 'Route', 'transport'],
    ],
  ],
  [
    'Manufacturing',
    'industry factory discrete assembly plant machining',
    [
      [
        'robotarm',
        'Robot arm',
        'industrial robot automation',
        path(
          'M2 14h7M3.500 14v-2h4v2M5.500 12l-.7-4.300M5.600 5.900l3.300-1.800M10.800 4.400l1.700 2.100M11 9V7.500l1.500-1 1.500 1V9',
        ) +
          circle(4.5, 6.5, 1.2) +
          circle(10, 3.5, 1.2),
      ],
      [
        'conveyor',
        'Conveyor',
        'belt line assembly',
        rect(1.5, 9.5, 13, 4, 2) +
          path('M3.5 9.500V6H7v3.500M9.500 9.500V7h3v2.500') +
          dots(4, 11.5, 8, 11.5, 12, 11.5),
      ],
      [
        'weldmask',
        'Welding mask',
        'welder fabrication',
        path('M3.5 4.500L8 2l4.500 2.500v6L8 14.500l-4.500-4zM5.500 6.500h5V9h-5z'),
      ],
      [
        'caliper',
        'Caliper',
        'measure precision metrology',
        path(
          'M1.5 3h13v2.500h-13zM2.500 5.500V13L5 10V5.500M10.500 5.500V10L8 13V5.500M4 3v1M6.500 3v1M9 3v1M11.500 3v1',
        ),
      ],
      [
        'printer3d',
        '3D printer',
        'additive manufacturing prototype',
        path('M2.5 14V2.500h11V14M1.500 14h13M2.500 5h11M7 5v1.500L8 8l1-1.500V5M5.500 14v-3h5v3'),
      ],
      [
        'nut',
        'Nut',
        'fastener hardware',
        path('M8 1.500l5.600 3.250v6.500L8 14.500l-5.600-3.250v-6.500z') + circle(8, 8, 2.6),
      ],
      [
        'screw',
        'Screw',
        'fastener bolt',
        path('M4.5 2h7l-1 2.500h-5zM6.500 4.500v8l1.500 2 1.500-2v-8M6.500 7l3-1M6.500 9.500l3-1M6.500 12l3-1'),
      ],
      [
        'anvil',
        'Anvil',
        'forge metalwork',
        path('M3.5 4h11c0 2-1.500 3.500-4 3.500V10l2 2.500V14h-8v-1.500l2-2.500V7.500C5 7.500 3.500 7 1.500 5.500h2z'),
      ],
      [
        'controlpanel',
        'Control panel',
        'operator hmi scada',
        path('M1.5 2.500h13v11h-13zM9 5h3.500M9 7.500h3.500M4 11h1M7 11h1M10 11h2.500') + circle(5, 6.2, 1.6),
      ],
      ['factory', 'Factory', 'plant'],
      ['gear', 'Gear', 'mechanical'],
      ['wrench', 'Wrench', 'tooling'],
      ['hardhat', 'Hard hat', 'safety'],
    ],
  ],
  [
    'Maritime and fisheries',
    'shipping port sea vessel fishing marine',
    [
      [
        'anchor',
        'Anchor',
        'port harbour mooring',
        circle(8, 3.5, 1.7) + path('M8 5.200V14M5 7.500h6M2.500 9.500C2.500 12 5 14 8 14s5.500-2 5.500-4.500'),
      ],
      [
        'cargoship',
        'Cargo ship',
        'container vessel freight',
        path('M1.5 9.500h13l-2 4.500h-9zM3.500 9.500V7h3v2.500M6.500 9.500v-4h3v4M9.500 9.500V7h3v2.500'),
      ],
      [
        'sailboat',
        'Sailboat',
        'yacht sailing',
        path('M8 1.500V11M8 2.500l5 8.500H8M8 4.500L4 11h4M2 12.500h12l-1.500 2h-9z'),
      ],
      [
        'lighthouse',
        'Lighthouse',
        'beacon navigation coast',
        path(
          'M6 14.500l1-8h2l1 8M5 14.500h6M6.500 4h3v2.500h-3zM6.500 4L8 2.500 9.500 4M4 4.500l-2-.5M4 6l-2 .5M12 4.500l2-.5M12 6l2 .5M6.500 10.500h3',
        ),
      ],
      [
        'helm',
        'Helm',
        'ship wheel steering captain',
        circle(8, 8, 4.2) +
          circle(8, 8, 1.2) +
          path(
            'M8 1.500v5.300M8 9.200v5.300M1.500 8h5.300M9.200 8h5.300M3.400 3.400l3.800 3.800M8.800 8.800l3.800 3.800M12.600 3.400L8.800 7.200M7.200 8.800l-3.800 3.800',
          ),
      ],
      [
        'fish',
        'Fish',
        'fishery catch seafood',
        path('M1.5 8c2-3 4-4 6.500-4s4 1.500 4.500 4c-.5 2.500-2 4-4.500 4s-4.500-1-6.500-4zM12.500 8l2-3v6z') +
          dots(5, 7.3),
      ],
      ['fishhook', 'Fish hook', 'angling fishing', path('M9 4v6.500a3 3 0 01-6 0V8l2 2') + circle(9, 2.8, 1.2)],
      ['wave', 'Wave', 'sea ocean'],
      ['container', 'Container', 'port'],
      ['compass', 'Compass', 'navigation'],
      ['lifebuoy', 'Lifebuoy', 'safety'],
    ],
  ],
  [
    'Marketing',
    'advertising brand campaign promotion sales communication',
    [
      [
        'billboard',
        'Billboard',
        'outdoor advertising poster',
        path('M1.5 2.500h13v7h-13zM5 9.500v5M11 9.500v5M3.500 14.500h9M4 5h5M4 7h3'),
      ],
      [
        'audience',
        'Audience',
        'segment target group persona',
        circle(8, 5, 2) +
          circle(3.5, 6.5, 1.5) +
          circle(12.5, 6.5, 1.5) +
          path(
            'M4.5 13.500C4.800 11.200 6 10 8 10s3.200 1.200 3.500 3.500M1.500 12c.2-1.300.8-2.200 2-2.500M14.500 12c-.2-1.300-.8-2.200-2-2.500',
          ),
      ],
      [
        'thumbsup',
        'Thumbs up',
        'like engagement approval',
        path(
          'M2 7.500h2.500V14H2zM4.500 8L7 2.500a1.500 1.500 0 012.500 1.300L9 6.500h3.500A1.500 1.500 0 0114 8.300l-1 4.500a1.500 1.500 0 01-1.500 1.200h-7',
        ),
      ],
      [
        'feed',
        'Feed',
        'social media rss content',
        circle(3.3, 12.7, 1.2) + path('M2.5 7.500a6 6 0 016 6M2.500 3A10.500 10.500 0 0113 13.500'),
      ],
      ['megaphone', 'Megaphone', 'announce'],
      ['trend', 'Trend', 'growth'],
      ['mail', 'Mail', 'newsletter'],
      ['coupon', 'Coupon', 'promotion'],
      ['star', 'Star', 'rating'],
      ['target', 'Target', 'goal'],
    ],
  ],
  [
    'Media and publishing',
    'broadcast film press news publishing entertainment',
    [
      [
        'clapperboard',
        'Clapperboard',
        'film movie production',
        path('M2 7h12v7H2zM2 7l-.5-2.500L13 2l.5 2.500zM4.800 3.800l1 2.400M8 3.100l1 2.400M11 2.400l1 2.500'),
      ],
      [
        'film',
        'Film',
        'reel cinema footage',
        path(
          'M3 1.500h10v13H3zM5.500 1.500v13M10.500 1.500v13M3 5h2.500M3 8h2.500M3 11h2.500M10.500 5H13M10.500 8H13M10.500 11H13',
        ),
      ],
      ['tv', 'Television', 'broadcast channel', path('M1.5 4.500h13V13h-13zM5 1.500l3 3 3-3M4.500 14.500h7')],
      [
        'radio',
        'Radio',
        'broadcast audio station',
        path('M1.5 5.500h13v8h-13zM3.500 5.500l8-3.500M9.500 8h3M9.500 10.500h3') + circle(5.5, 9.5, 2),
      ],
      [
        'newspaper',
        'Newspaper',
        'press news journalism',
        path(
          'M12 13.500H3A1.500 1.500 0 011.500 12V2.500H12V12a1.500 1.500 0 001.500 1.500A1.500 1.500 0 0014.500 12V5.500H12M4 5h5.500v3H4zM4 10.500h5.500',
        ),
      ],
      [
        'openbook',
        'Open book',
        'publishing reading',
        path(
          'M8 4c-1.500-1-3.500-1.500-6.500-1.500v10c3 0 5 .5 6.500 1.500 1.500-1 3.500-1.500 6.500-1.500v-10C11.500 2.500 9.500 3 8 4zM8 4v10',
        ),
      ],
      [
        'printer',
        'Printer',
        'print press',
        path('M4 5.500V2h8v3.500M4 11.500H2v-6h12v6h-2M4 9.500h8v5H4z') + dots(11.5, 7.5),
      ],
      [
        'bookstack',
        'Books',
        'stack titles catalogue',
        path(
          'M2.5 11H14v3.500H2.500zM1.500 7.500h11V11h-11zM3.500 4h10v3.500h-10zM4.500 12.750h2M3.500 9.250h2M5.500 5.750h2',
        ),
      ],
      ['camera', 'Camera', 'photo'],
      ['mic', 'Microphone', 'podcast'],
      ['video', 'Video', 'stream'],
      ['headphones', 'Headphones', 'audio'],
    ],
  ],
  [
    'Mining',
    'mine minerals metals quarry extraction resources',
    [
      [
        'pickaxe',
        'Pickaxe',
        'dig miner tool',
        path('M3 13.500l9.300-9.300M7 2.500c2.500 0 4.200.8 5.500 2s2 2.800 2 5'),
      ],
      [
        'minerhelmet',
        'Miner helmet',
        'headlamp safety',
        path('M2.5 10.500a5.500 5.500 0 0111 0M1.500 10.500h13v2h-13zM8 5V3.500') + circle(8, 7.6, 1.3),
      ],
      [
        'minecart',
        'Mine cart',
        'wagon ore transport',
        path('M2 5.500h12L12.500 11h-9zM4.500 5.500L6 3.500l2 1L9.500 3l2 2.500') +
          circle(5.5, 12.5, 1.3) +
          circle(10.5, 12.5, 1.3),
      ],
      [
        'gem',
        'Gem',
        'diamond precious stone',
        path('M4.5 2.500h7l3 3.500L8 14 1.500 6zM1.500 6h13M6 6l2 8 2-8M4.500 2.500L6 6l2-3.500L10 6l1.500-3.500'),
      ],
      [
        'excavator',
        'Excavator',
        'digger shovel open pit',
        rect(1.5, 11.5, 8, 3, 1.5) + path('M3 11.500v-4h4v4M7 9l3.500-5.500 3 4.500M12 9.500L13.500 8l1 3H12z'),
      ],
      [
        'mineshaft',
        'Mine shaft',
        'headframe underground winding',
        circle(8, 3.5, 2) + path('M8 5.500V14M4 14l4-8.500 4 8.500M5.500 11h5M2 14h12'),
      ],
      [
        'ore',
        'Ore',
        'rock mineral raw',
        path('M4 13.500L1.500 9l3-5 5-1.500 4 3 1 5-3.500 3zM4.500 4L7 8.500l-3 5M7 8.500l6.500-3M7 8.500l4 5'),
      ],
      [
        'haultruck',
        'Haul truck',
        'dump truck dumper',
        path('M1.5 9V5.500H9l1.500-2h4M9 5.500V9M10.500 6.500H13V9M1.500 9h13v1.500') +
          circle(4.5, 11.5, 2) +
          circle(11.5, 11.5, 2),
      ],
      [
        'strata',
        'Strata',
        'geology layers seam deposit',
        path('M2 2.500h12V14H2zM2 6c3 1.500 4-1 6 0s3 1.500 6 0M2 10c2-1 4 1 6 0s4-1 6 0') + dots(5, 12, 10.5, 12.2),
      ],
      [
        'explosive',
        'Explosive',
        'dynamite blasting',
        path(
          'M4.5 6.500h7V14h-7zM7 6.500V14M9.500 6.500V14M4.500 9h7M4.500 11.500h7M8 6.500V5c0-1.500 2.500-1 2.500-2.500',
        ) + dots(11.8, 1.8),
      ],
      ['ingot', 'Ingot', 'gold bar bullion metal', path('M5 4.500h6l3 6.500H2zM2 11v2.500h12V11')],
      ['hardhat', 'Hard hat', 'safety'],
      ['conveyor', 'Conveyor', 'belt'],
    ],
  ],
  [
    'Nonprofit',
    'charity ngo foundation volunteering aid community',
    [
      ['donate', 'Donate', 'donation give fundraising', circle(8, 4.5, 2.8) + path(hand)],
      ['ribbon', 'Awareness ribbon', 'cause campaign support', path('M5 14.500L10 5a2.300 2.300 0 10-4 0l5 9.500')],
      [
        'raisedhand',
        'Raised hand',
        'volunteer participate',
        path(
          'M4.5 9V4.500a1 1 0 012 0V8M6.500 7V3a1 1 0 012 0v4M8.500 7V3.500a1 1 0 012 0V8M10.500 8.500V6a1 1 0 012 0v4.500a4 4 0 01-4 4H8a3.500 3.500 0 01-3-1.700L3 9.800a1 1 0 011.700-1L5.500 10',
        ),
      ],
      [
        'family',
        'Family',
        'household community',
        circle(4.5, 4, 1.8) +
          circle(11.5, 4, 1.8) +
          circle(8, 8.5, 1.4) +
          path(
            'M1.5 13.500V10a2.500 2.500 0 014.700-1.200M9.800 8.800A2.500 2.500 0 0114.500 10v3.500M5.500 14.500V13a2.500 2.500 0 015 0v1.500',
          ),
      ],
      [
        'bowl',
        'Food aid',
        'bowl meal relief',
        path(
          'M1.5 8h13c0 3.500-2.500 6-6.500 6S1.500 11.500 1.500 8zM5 5.500c0-1.500 1-1.500 1-3M8 5.500c0-1.500 1-1.500 1-3M11 5.500c0-1.500 1-1.500 1-3',
        ),
      ],
      ['handheart', 'Care', 'support help'],
      ['heart', 'Heart', 'love'],
      ['globe', 'Globe', 'international'],
      ['tent', 'Shelter', 'relief camp'],
    ],
  ],
  [
    'Oil and gas',
    'petroleum upstream downstream refinery drilling lng',
    [
      [
        'barrel',
        'Barrel',
        'oil drum crude',
        rect(3.5, 2, 9, 12, 1.5) + path('M3.5 5.500h9M3.500 10.500h9M8 7.200v1.600'),
      ],
      [
        'derrick',
        'Derrick',
        'drilling rig well',
        path(
          'M5.5 2h5l3 12.500h-11zM4.700 6h6.600M3.800 10h8.400M5.500 2l5.800 4M10.500 2L4.700 6M4.700 6l7.500 4M11.300 6L3.800 10',
        ),
      ],
      [
        'gascylinder',
        'Gas cylinder',
        'lpg bottle pressure',
        rect(4.5, 5, 7, 9.5, 2) + path('M6.5 5V3.500h3V5M8 3.500V2M6.500 2h3M4.500 8.500h7'),
      ],
      [
        'platform',
        'Offshore platform',
        'rig offshore production',
        path(
          'M1.5 8h13v2h-13zM3.500 10v4.500M12.500 10v4.500M8 10v4.500M3.500 8V5.500h4V8M9.500 8L11 2l1.500 6M10 6h2',
        ),
      ],
      ['flame', 'Flame', 'gas flare'],
      ['pipe', 'Pipeline', 'pipe'],
      ['valve', 'Valve', 'control'],
      ['storagetank', 'Storage tank', 'tank farm'],
      ['fuelpump', 'Fuel pump', 'retail'],
      ['drop', 'Drop', 'oil'],
    ],
  ],
  [
    'Packaging and print',
    'packaging labels boxes printing wrapping',
    [
      [
        'carton',
        'Carton',
        'open box cardboard',
        path('M2.5 6.500h11V14h-11zM2.500 6.500l-1-3h5l1.500 3 1.500-3h5l-1 3'),
      ],
      ['tape', 'Tape', 'adhesive seal roll', circle(6.5, 8, 5) + circle(6.5, 8, 2) + path('M6.5 13h8v-2.500')],
      [
        'fragile',
        'Fragile',
        'handle with care glass',
        path('M4.5 2h7c0 4-1 6-3.500 6S4.500 6 4.500 2zM8 8v6M5.500 14h5M7.500 2l1 2L7 5.500l1 2'),
      ],
      [
        'label',
        'Label',
        'shipping label sticker',
        path(
          'M2 3h12v10H2zM4 5.500h4M4 7.500h3M4.500 9.500v1.500M6 9.500v1.500M8.500 9.500v1.500M10 9.500v1.500M11.500 9.500v1.500',
        ),
      ],
      [
        'thisway',
        'This way up',
        'orientation arrows handling',
        path('M2 14h12M5 11.500V3M3 5l2-2 2 2M11 11.500V3M9 5l2-2 2 2'),
      ],
      ['parcel', 'Parcel', 'box'],
      ['package', 'Package', 'product'],
      ['printer', 'Printer', 'print'],
      ['barcode', 'Barcode', 'code'],
      ['recycle', 'Recycle', 'recyclable'],
    ],
  ],
  [
    'Pharma and life sciences',
    'pharmaceutical biotech drugs medicine laboratory genomics',
    [
      [
        'dna',
        'DNA',
        'genetics genome helix',
        path(
          'M5 1.500c0 4 6 4 6 6.500s-6 2.500-6 6.500M11 1.500c0 4-6 4-6 6.500s6 2.500 6 6.500M6 3.500h4M6 12.500h4M6.500 6h3M6.500 10h3',
        ),
      ],
      [
        'molecule',
        'Molecule',
        'compound structure chemistry',
        circle(4, 4.5, 2) +
          circle(12, 5.5, 1.6) +
          circle(7.5, 11.5, 2.3) +
          path('M4.9 6.300l1.600 3.100M10.900 6.700L9 9.700M6 4.700l4.400.6'),
      ],
      [
        'pillbottle',
        'Pill bottle',
        'prescription medication',
        path('M4.5 2h7v2.500h-7zM5 4.500v9a1 1 0 001 1h4a1 1 0 001-1v-9M5 7.500h6M5 11.500h6M7.500 9.500h1'),
      ],
      [
        'vial',
        'Vial',
        'ampoule dose vaccine',
        path('M5.5 2h5M6.500 2v3.500L5.500 7v7.500h5V7L9.500 5.500V2M5.500 10h5'),
      ],
      [
        'cell',
        'Cell',
        'biology culture organism',
        path('M8 2c3.500 0 6 2 6 5.500 0 4-2.500 6.500-6.500 6.500C4 14 2 11.500 2 8.500 2 5 4.500 2 8 2z') +
          circle(7, 8.5, 2) +
          dots(10.5, 6, 10.8, 10.3),
      ],
      [
        'mortar',
        'Mortar and pestle',
        'pharmacy compounding',
        path('M2.5 7h11c0 3.500-2 6-5.500 6S2.500 10.500 2.500 7zM5.500 14.500h5M9 7l3.500-5L14 3l-2.500 4'),
      ],
      ['pill', 'Pill', 'drug'],
      ['syringe', 'Syringe', 'vaccine'],
      ['microscope', 'Microscope', 'research'],
      ['testtubes', 'Test tubes', 'assay'],
      ['petri', 'Petri dish', 'culture'],
    ],
  ],
  [
    'Production',
    'process production operations plant shop floor batch',
    [
      [
        'furnace',
        'Furnace',
        'kiln oven heat smelter',
        path('M3 14.500v-9h10v9zM6 5.500V2h4v3.500M5.500 14.500V11a2.500 2.500 0 015 0v3.500') + dots(8, 12.2),
      ],
      [
        'mixer',
        'Mixer',
        'agitator blending tank',
        path('M3 3.500h10v7a4 4 0 01-4 4H7a4 4 0 01-4-4zM8 1.500V10M6 1.500h4') + ellipse(8, 11, 2.5, 1),
      ],
      ['valve', 'Valve', 'flow control shut-off', path('M2 6.500L8 10l-6 3.500zM14 6.500L8 10l6 3.500zM8 10V4M5 4h6')],
      [
        'pipe',
        'Pipe',
        'piping line',
        path('M1.5 4h6A4.500 4.500 0 0112 8.500v6M1.500 8H7a1 1 0 011 1v5.500M3 3v6M7 13h6'),
      ],
      [
        'storagetank',
        'Storage tank',
        'vessel silo bulk',
        path('M3.5 14V5.500a4.500 3 0 019 0V14M2 14h12M3.500 8h9M10.500 8v6M10.500 10h2M10.500 12h2'),
      ],
      [
        'andon',
        'Andon light',
        'signal tower status line',
        path(
          'M6 2.500h4v9H6zM6 5.500h4M6 8.500h4M8 11.500V14M5 14h6M3.500 4L2 3.500M3.500 7H2M12.500 4l1.500-.5M12.500 7H14',
        ),
      ],
      [
        'workorder',
        'Work order',
        'job ticket instruction',
        path('M3.5 3h9v11.500h-9zM6 1.500h4V4H6zM5.500 7.500l1 1 2-2M5.500 11.500h5M9.500 8h1'),
      ],
      [
        'stopwatch',
        'Stopwatch',
        'cycle time takt',
        circle(8, 9, 5.2) + path('M8 9V6M6.500 1.500h3M8 1.500v2.300M12 4.500l1-1'),
      ],
      ['conveyor', 'Conveyor', 'line'],
      ['factory', 'Factory', 'plant'],
      ['controlpanel', 'Control panel', 'operator'],
      ['gauge', 'Gauge', 'pressure'],
      ['cycle', 'Cycle', 'batch'],
    ],
  ],
  [
    'Public safety',
    'police fire emergency services security rescue',
    [
      [
        'policebadge',
        'Police badge',
        'law enforcement officer',
        path('M8 1.500L10 3h3v4.500c0 3.500-2 5.500-5 7-3-1.500-5-3.500-5-7V3h3z') + circle(8, 7.5, 2),
      ],
      [
        'siren',
        'Siren',
        'alarm emergency light',
        path(
          'M4.5 11.500V8a3.500 3.500 0 017 0v3.500M3 11.500h10V14H3zM8 2.800V1.500M3.300 4l-.8-.8M12.700 4l.8-.8M1.500 8h1M13.500 8h1',
        ),
      ],
      [
        'extinguisher',
        'Fire extinguisher',
        'fire safety',
        path('M5.5 6.500a2.500 2.500 0 015 0v8h-5zM8 4V2.500M6 2.500h4l2.500 2M5.500 9h5M5.500 11.500h5'),
      ],
      [
        'handcuffs',
        'Handcuffs',
        'arrest custody',
        circle(4.2, 10.5, 2.8) +
          circle(11.8, 10.5, 2.8) +
          path('M5.200 7.900C6 5 10 5 10.800 7.900', ' stroke-dasharray="1.600 1.400"'),
      ],
      [
        'fingerprint',
        'Fingerprint',
        'forensics biometric identity',
        path(
          'M3.5 12c-.5-1.500-.7-3-.7-4.500a5.200 5.200 0 0110.400 0c0 2-.2 3.500-.7 5M5.500 13.500c-.5-2-.7-4-.7-6a3.200 3.200 0 016.400 0c0 2.500-.2 4.500-.9 6.500M8 7.500c0 2.500-.2 4.500-.8 6.500',
        ),
      ],
      [
        'cctv',
        'CCTV',
        'surveillance camera monitoring',
        path('M2.5 4l9 2.500-1 3.500-9-2.500zM10.800 8.300l2.300.6.5-1.800-2.300-.6M5 8.500V12H2M2 10v4'),
      ],
      ['exit', 'Emergency exit', 'evacuation escape', path('M9.5 2.500h-7v11h7M6.500 8h8M12 5.500L14.500 8 12 10.500')],
      ['hydrant', 'Hydrant', 'fire water'],
      ['ambulance', 'Ambulance', 'emergency'],
      ['firstaid', 'First aid', 'rescue'],
      ['flame', 'Fire', 'blaze'],
      ['bell', 'Alarm', 'alert'],
    ],
  ],
  [
    'Public sector',
    'municipality local authority council civil service citizens',
    [
      [
        'townhall',
        'Town hall',
        'city hall municipality council',
        path('M2 14V7.500h12V14M1.500 14h13M6 7.500v-4l2-2 2 2v4M4.500 10v4M11.500 10v4M7 14v-3h2v3') + dots(8, 4.8),
      ],
      [
        'idcard',
        'ID card',
        'identity citizen resident',
        path('M1.5 3.500h13v9h-13zM3 10.500C3.300 9.500 4 9 5 9s1.700.5 2 1.500M9.500 6.500h3M9.500 9.500h3') +
          circle(5, 7, 1.3),
      ],
      [
        'passport',
        'Passport',
        'travel document nationality',
        path('M3.5 1.500h9v13h-9zM5.500 6.500h5M8 4C7 5 7 8 8 9M8 4c1 1 1 4 0 5M6 12h4') + circle(8, 6.5, 2.5),
      ],
      [
        'permit',
        'Permit',
        'licence approval application',
        path('M3 1.500h10v13H3zM5.500 4.500h5M5.500 7h5M5.500 11l1.500 1.500 3-3'),
      ],
      ['stamp', 'Stamp', 'official seal approve', path('M6 2.500h4V5L9 8v1.500h4V12H3V9.500h4V8L6 5zM2.500 14h11')],
      [
        'handheart',
        'Social services',
        'care welfare benefits support',
        path('M8 8.500S5 6.700 5 4.600A1.700 1.700 0 018 3.700a1.700 1.700 0 013 .9c0 2.100-3 3.900-3 3.900z' + hand),
      ],
      [
        'streetlamp',
        'Street lamp',
        'public space lighting',
        path(
          'M5 14.500V4a2.500 2.500 0 015 0M3 14.500h4M8.500 4H13l-1 2H9.500zM10.750 8v1.500M8.500 7.500l-.7 1.200M13 7.500l.7 1.200',
        ),
      ],
      ['institution', 'Institution', 'agency'],
      ['family', 'Residents', 'citizens'],
      ['parcels', 'Land registry', 'cadastre'],
      ['dumpster', 'Waste collection', 'refuse'],
    ],
  ],
  [
    'Rail',
    'railway train metro tram rolling stock',
    [
      [
        'train',
        'Train',
        'railway passenger',
        path(
          'M4 2h8a1.500 1.500 0 011.500 1.500v7A1.500 1.500 0 0112 12H4a1.500 1.500 0 01-1.500-1.500v-7A1.500 1.500 0 014 2zM2.500 7h11M5 12l-1.500 2.500M11 12l1.500 2.500M8 2v5',
        ) + dots(5.5, 9.5, 10.5, 9.5),
      ],
      [
        'tram',
        'Tram',
        'light rail streetcar',
        path('M3 4.500h10V12H3zM3 8h10M5 12l-1 2.500M11 12l1 2.500M8 4.500V2M5 2h6') + dots(5.5, 10, 10.5, 10),
      ],
      [
        'railtrack',
        'Track',
        'rails line infrastructure',
        path('M4.5 1.500l-2 13M11.500 1.500l2 13M3.500 4.500h9M3 8h10M2.500 11.500h11'),
      ],
      [
        'locomotive',
        'Locomotive',
        'engine freight steam',
        path('M2 6h4v5H2zM6 7.500h6.500V11H6zM10.500 7.500V4.500M9.500 4.500h2M1.500 4.500h5M12.500 11l2 1.500') +
          circle(4, 12.2, 1.4) +
          circle(8, 12.2, 1.4) +
          circle(11.3, 12.2, 1.4),
      ],
      [
        'railcrossing',
        'Level crossing',
        'crossbuck railway crossing',
        path('M3 2.500l10 5M13 2.500l-10 5M8 5v9.500M6 14.500h4'),
      ],
      ['ticket', 'Ticket', 'fare'],
      ['signpost', 'Signpost', 'station'],
      ['timetable', 'Timetable', 'schedule'],
    ],
  ],
  [
    'Real estate and architecture',
    'property housing buildings architect broker',
    [
      [
        'floorplan',
        'Floor plan',
        'layout rooms drawing',
        path('M2 2h12v12H2zM2 8h4M8 2v4.500M8 9v5M8 9h2.500M12.500 9H14'),
      ],
      [
        'housekey',
        'House key',
        'home ownership handover',
        path('M2 7.500L8 2l6 5.500M3.500 6.500V14h9V6.500M8 10.300V13M8 12h1') + circle(8, 9, 1.3),
      ],
      [
        'salesign',
        'For sale sign',
        'listing sale rent',
        path(
          'M3 14.500V2.500M3 3.500h10.500M5.500 3.500v2M11.500 3.500v2M4.500 5.500h8v5h-8zM6.500 8h4M1.500 14.500h3',
        ),
      ],
      ['door', 'Door', 'entrance access', path('M3.5 14.500v-13h9v13M1.500 14.500h13') + dots(10, 8.2)],
      ['windowpane', 'Window', 'glazing facade', path('M2.5 2h11v12h-11zM8 2v12M2.500 8h11M1.500 14h13')],
      [
        'dividers',
        'Dividers',
        'drafting architect design',
        circle(8, 3, 1.3) + path('M7.500 4.200L4 14M8.500 4.200L12 14M5.300 10.500c1.700 1.200 3.700 1.200 5.400 0'),
      ],
      [
        'skyline',
        'Skyline',
        'city towers urban',
        path(
          'M1.5 14.500h13M2.500 14.500V8h3v6.500M5.500 14.500v-11h4v11M9.500 14.500v-8h4v8M7 6h1M7 8.500h1M7 11h1M11 9h1M11 11.500h1',
        ),
      ],
      [
        'elevator',
        'Elevator',
        'lift floors',
        rect(2.5, 1.5, 11, 13, 1) + path('M8 1.500v13M4 8.500l1.250-2 1.250 2zM9.500 7.500l1.250 2 1.250-2z'),
      ],
      ['home', 'Home', 'house'],
      ['building', 'Building', 'office'],
      ['parcels', 'Plots', 'land'],
      ['ruler', 'Ruler', 'measure'],
    ],
  ],
  [
    'Research',
    'science r&d laboratory study innovation',
    [
      [
        'microscope',
        'Microscope',
        'laboratory biology examine',
        path('M3.5 14h10M5 11h5M5.500 3L8 2l2 5-2.500 1zM8.300 7.700l.5 1.300M10 5.500A5 5 0 0111 14'),
      ],
      [
        'testtubes',
        'Test tubes',
        'samples laboratory',
        path(
          'M3.5 2h5M4.500 2v9.500a1.500 1.500 0 003 0V2M8.500 2h5M9.500 2v9.500a1.500 1.500 0 003 0V2M4.500 7.500h3M9.500 6h3',
        ),
      ],
      [
        'petri',
        'Petri dish',
        'culture microbiology',
        ellipse(8, 6, 6, 2.5) +
          path('M2 6v3.500C2 10.900 4.700 12 8 12s6-1.100 6-2.500V6') +
          dots(6, 6.3, 9.5, 5.5, 8.5, 7),
      ],
      [
        'pipette',
        'Pipette',
        'dropper dose sample',
        path('M9.5 5.500l-5 5-1 2 2-1 5-5M8.500 4.500l3 3M10 4l1-1.200a1.800 1.800 0 012.300 2.300L12 6') +
          dots(2.3, 14),
      ],
      [
        'telescope',
        'Telescope',
        'astronomy observation',
        path('M2 8.500L10.500 4l1.500 3-8.500 4.500zM10.500 4l2-1L14 6l-2 1M7 10l-2 4.500M7 10l2.500 4.500'),
      ],
      [
        'magnet',
        'Magnet',
        'physics field attraction',
        path('M3 2.500h3.500V8a1.500 1.500 0 003 0V2.500H13V8A5 5 0 013 8zM3 5h3.500M9.500 5H13'),
      ],
      [
        'bellcurve',
        'Distribution',
        'bell curve statistics normal',
        path('M1.5 13h13M2 11.500c3 0 3.500-8 6-8s3 8 6 8M8 3.500V13'),
      ],
      [
        'article',
        'Article',
        'paper journal publication',
        path('M3 1.500h10v13H3zM5.500 4.500h5M5.500 7h2M5.500 9.500h2M5.500 12h2M9.500 7H11v5H9.500z'),
      ],
      [
        'survey',
        'Survey',
        'questionnaire poll',
        path('M3 2.500h10v12H3zM8.500 6H11M8.500 9H11M8.500 12H11') +
          circle(5.8, 6, 1) +
          circle(5.8, 9, 1) +
          circle(5.8, 12, 1),
      ],
      ['beaker', 'Beaker', 'experiment'],
      ['atom', 'Atom', 'physics'],
      ['dna', 'DNA', 'genetics'],
      ['bulb', 'Hypothesis', 'idea'],
      ['scatter', 'Scatter plot', 'data'],
    ],
  ],
  [
    'Retail and e-commerce',
    'shop store commerce merchandising point of sale',
    [
      [
        'storefront',
        'Storefront',
        'shop store outlet',
        path(
          'M2 6.500l1.500-4h9l1.500 4M2 6.500a2 2 0 004 0 2 2 0 004 0 2 2 0 004 0M3 8.500V14h10V8.500M6.500 14v-3.500h3V14',
        ),
      ],
      [
        'barcode',
        'Barcode',
        'scan sku ean',
        path('M2.5 3v10M7 3v10M11 3v10', ' stroke-width="2"') + path('M5 3v10M9 3v10M13.500 3v10'),
      ],
      [
        'qrcode',
        'QR code',
        'scan link',
        path('M2 2h4.500v4.500H2zM9.500 2H14v4.500H9.500zM2 9.500h4.500V14H2zM9.500 9.500h2v2h-2zM11.500 14H14v-2') +
          dots(4.25, 4.25, 11.75, 4.25, 4.25, 11.75, 14, 9.5),
      ],
      [
        'register',
        'Cash register',
        'checkout till pos',
        path('M2 9.500h12V14H2zM3.500 9.500l1-4h7l1 4M6 5.500v-3h5.500v3M5.500 7.500h5M7 11.750h2'),
      ],
      [
        'salestag',
        'Sale tag',
        'price discount offer',
        path('M8.5 1.500h6v6l-7 7-6-6zM5.500 8.500L8 11M7.500 6.500L10 9') + dots(11.8, 4.2),
      ],
      [
        'shelves',
        'Shelves',
        'assortment stock display',
        path(
          'M2 1.500v13M14 1.500v13M2 5.500h12M2 10h12M2 14h12M4 5.500V3h2.500v2.500M9 5.500v-2h3v2M4.500 10V8h3v2M9.500 14v-2H12v2',
        ),
      ],
      ['cart', 'Cart', 'basket'],
      ['shoppingbag', 'Shopping bag', 'purchase'],
      ['card', 'Card', 'payment'],
      ['receipt', 'Receipt', 'bill'],
      ['coupon', 'Coupon', 'voucher'],
      ['parcel', 'Parcel', 'delivery'],
    ],
  ],
  [
    'Social care and childcare',
    'welfare elderly care children disability community services',
    [
      [
        'stroller',
        'Stroller',
        'pram baby childcare',
        path('M1.5 2.500H3l1.500 6h8a5 5 0 00-5-5v5M4.500 8.500L6 11.500h5.500') +
          circle(5.5, 13, 1.3) +
          circle(11.5, 13, 1.3),
      ],
      [
        'teddy',
        'Teddy bear',
        'toy child nursery',
        circle(8, 6, 3.2) +
          circle(4.8, 3.3, 1.3) +
          circle(11.2, 3.3, 1.3) +
          ellipse(8, 11.8, 3.5, 2.7) +
          dots(6.8, 5.5, 9.2, 5.5) +
          path('M7.300 7.300h1.400'),
      ],
      ['cane', 'Walking stick', 'elderly care mobility', path('M10 14.500v-10a2.500 2.500 0 00-5 0v1M8.500 14.500h3')],
      [
        'babybottle',
        'Baby bottle',
        'infant feeding',
        path(
          'M6 6h4l1 2v5.500a1 1 0 01-1 1H6a1 1 0 01-1-1V8zM6 6V4.500h4V6M7 4.500c0-1.500.5-2.500 1-3 .5.5 1 1.500 1 3M5 10.500h2M5 12.500h2',
        ),
      ],
      [
        'accessibility',
        'Accessibility',
        'inclusion access for all',
        circle(8, 3, 1.5) + path('M2.5 6h11M8 6v4M8 10l-3 4.500M8 10l3 4.500'),
      ],
      ['handheart', 'Care', 'support'],
      ['wheelchair', 'Wheelchair', 'disability'],
      ['family', 'Family', 'household'],
      ['home', 'Home care', 'residential'],
      ['blocks', 'Play', 'nursery'],
    ],
  ],
  [
    'Space',
    'space astronomy satellites launch orbit',
    [
      [
        'planet',
        'Planet',
        'saturn ring orbit',
        circle(8, 8, 4) +
          path(
            'M4.300 9.800C2.400 10.900 1.400 11.900 1.700 12.400c.5.9 4-.4 7.700-2.700s6.300-4.800 5.800-5.600c-.3-.5-1.600-.200-3.400.500',
          ),
      ],
      [
        'satellite',
        'Satellite',
        'orbit communications earth observation',
        turned(-45, 'M6 6h4v4H6zM1.500 6.500H6v3H1.500zM10 6.500h4.500v3H10zM3.750 6.500v3M12.250 6.500v3M8 10v2') +
          path('M10.500 14a3.500 3.500 0 003.500-3.500'),
      ],
      [
        'astronaut',
        'Astronaut',
        'crew spacesuit',
        circle(8, 5.5, 3.5) + rect(6, 4.2, 4, 2.6, 1.3) + path('M3 14.500v-2a3 3 0 013-3h4a3 3 0 013 3v2M6.500 12h3'),
      ],
      ['moon', 'Moon', 'lunar night', path('M12.5 10.500a6 6 0 01-7-7 5.500 5.500 0 107 7z')],
      [
        'constellation',
        'Constellation',
        'stars sky map',
        path('M3 4l3.500 2.500 4-1.500L13 8l-3 4.500') +
          path('M3 4h.01M6.500 6.500h.01M10.500 5h.01M13 8h.01M10 12.500h.01', ' stroke-width="2.600"'),
      ],
      ['rocket', 'Rocket', 'launch'],
      ['telescope', 'Telescope', 'observatory'],
      ['satdish', 'Ground station', 'antenna'],
      ['star', 'Star', 'stellar'],
      ['sun', 'Sun', 'solar'],
    ],
  ],
  [
    'Sports and fitness',
    'sport athletics gym clubs leagues recreation',
    [
      [
        'soccer',
        'Football',
        'soccer ball',
        circle(8, 8, 6.2) +
          path(
            'M8 5.500l2.400 1.700-.9 2.800h-3l-.9-2.800zM8 5.500V2M10.400 7.200l3.300-1.200M9.500 10l2.100 2.900M6.500 10l-2.100 2.900M5.600 7.200L2.300 6',
          ),
      ],
      [
        'basketball',
        'Basketball',
        'ball court',
        circle(8, 8, 6.2) +
          path('M1.8 8h12.400M8 1.800v12.400M3.500 3.700c2 1.500 2 7 0 8.600M12.500 3.700c-2 1.500-2 7 0 8.600'),
      ],
      [
        'trophy',
        'Trophy',
        'cup winner championship',
        path(
          'M4.5 2h7v4.500a3.500 3.500 0 01-7 0zM4.500 3.500H2c0 2.500 1 3.500 2.700 3.800M11.500 3.500H14c0 2.500-1 3.500-2.700 3.800M8 10v2.500M6.500 12.500h3v2h-3zM5 14.500h6',
        ),
      ],
      [
        'dumbbell',
        'Dumbbell',
        'gym weights fitness',
        path('M5 8h6M3 4.500h2v7H3zM11 4.500h2v7h-2zM1.500 6.500v3M14.500 6.500v3'),
      ],
      [
        'winners',
        'Winners podium',
        'ranking first place',
        path('M1.5 14.500V9h4.300V5.500h4.400v2h4.300v7zM5.800 9v5.500M10.200 7.500v7'),
      ],
      [
        'stadium',
        'Stadium',
        'arena venue',
        ellipse(8, 6.5, 6.5, 4) +
          ellipse(8, 6.5, 3.5, 1.8) +
          path('M1.5 6.500V10c0 2.200 3 4 6.500 4s6.500-1.800 6.500-4V6.500'),
      ],
      ['stopwatch', 'Stopwatch', 'timing'],
      ['medal', 'Medal', 'award'],
      ['bicycle', 'Bicycle', 'cycling'],
      ['pulse', 'Pulse', 'heart rate'],
    ],
  ],
  [
    'Technology and cybersecurity',
    'it software hardware digital cyber security devices',
    [
      [
        'circuit',
        'Circuit',
        'pcb board traces',
        path('M3 4h4l2 2h3.500M3 12h4l2-2h3.500M3 8h4.500') +
          circle(13.5, 6, 1) +
          circle(13.5, 10, 1) +
          circle(8.5, 8, 1) +
          dots(2.5, 4, 2.5, 8, 2.5, 12),
      ],
      ['laptop', 'Laptop', 'notebook computer', path('M3 3h10v7.500H3zM1.500 12.500h13v1h-13z')],
      [
        'keyboard',
        'Keyboard',
        'typing input',
        rect(1.5, 4, 13, 8, 1.5) + dots(4, 6.8, 6.7, 6.8, 9.3, 6.8, 12, 6.8) + path('M5 9.500h6'),
      ],
      [
        'harddrive',
        'Hard drive',
        'disk storage',
        path('M3.5 2h9v12h-9zM5.500 12h2') + circle(8, 6.5, 2.8) + dots(8, 6.5),
      ],
      [
        'usb',
        'USB',
        'port connect drive',
        path(
          'M8 12.500V2.500M8 2.500L6.500 4.500M8 2.500l1.500 2M8 10.500L4.500 8V6.500M8 9l3.500-2V6M10.500 4h2v2h-2z',
        ) +
          circle(4.5, 5.5, 1) +
          circle(8, 13.5, 1),
      ],
      [
        'smartwatch',
        'Smartwatch',
        'wearable device',
        rect(4, 4, 8, 8, 2) + path('M5.500 4L6 1.500h4l.5 2.500M5.500 12l.5 2.500h4l.5-2.500M8 6.500V8l1 1'),
      ],
      [
        'sensor',
        'Sensor',
        'iot telemetry device',
        circle(8, 8, 1.5) +
          path('M5 5a4.200 4.200 0 000 6M11 5a4.200 4.200 0 010 6M3 3a7 7 0 000 10M13 3a7 7 0 010 10'),
      ],
      [
        'incognito',
        'Incognito',
        'anonymous privacy hacker',
        path('M1.5 7.500h13M4 7.500L5 3h6l1 4.500M7 11.500c.5-.5 1.500-.5 2 0') +
          circle(5, 11.5, 2) +
          circle(11, 11.5, 2),
      ],
      [
        'password',
        'Password',
        'credentials login secret',
        rect(1.5, 5, 13, 6, 1.5) + dots(4.5, 8, 7, 8, 9.5, 8) + path('M11.500 9.500H13'),
      ],
      [
        'skull',
        'Malware',
        'skull threat virus attack',
        path('M3 8a5 5 0 0110 0c0 1.800-.8 3-2 3.800V14H5v-2.200C3.800 11 3 9.800 3 8zM7 14v-1.500M9 14v-1.500') +
          circle(6, 8, 1.2) +
          circle(10, 8, 1.2),
      ],
      ['chip', 'Chip', 'processor'],
      ['server', 'Server', 'data centre'],
      ['shield', 'Shield', 'protection'],
      ['lock', 'Lock', 'encryption'],
      ['fingerprint', 'Fingerprint', 'biometric'],
      ['bug', 'Bug', 'vulnerability'],
      ['cloud', 'Cloud', 'hosting'],
    ],
  ],
  [
    'Telecommunications',
    'telecom network operator mobile broadband connectivity',
    [
      [
        'celltower',
        'Cell tower',
        'mast antenna base station 5g',
        path(
          'M5.5 14.500L8 7l2.500 7.500M6.300 12h3.400M4.500 2.500a5 5 0 000 6M11.500 2.500a5 5 0 010 6M6.300 4a2.500 2.500 0 000 3M9.700 4a2.500 2.500 0 010 3',
        ) + dots(8, 5.5),
      ],
      [
        'satdish',
        'Satellite dish',
        'antenna receiver uplink',
        path('M2.5 4A7 7 0 0012 13.500zM7.300 8.700l3-3M4.500 11.500v3h5') + circle(11.2, 4.8, 1.1),
      ],
      [
        'router',
        'Router',
        'modem wifi gateway',
        path('M1.5 9.500h13V13h-13zM4 9.500V5M12 9.500V5M6.500 6a2 2 0 013 0M10 11.250h2.500') +
          dots(4, 11.2, 6.5, 11.2),
      ],
      [
        'ethernet',
        'Ethernet',
        'port lan cable',
        path('M2 3h12v10H2zM4.500 10.500v-3H6V6h4v1.500h1.500v3zM6.500 10.500V9M8 10.500V9M9.500 10.500V9'),
      ],
      [
        'simcard',
        'SIM card',
        'subscriber mobile',
        path('M3.5 1.500h6l3 3v10h-9zM5.500 7.500h5V12h-5zM8 7.500V12M5.500 9.750h5'),
      ],
      [
        'signalbars',
        'Signal bars',
        'coverage reception strength',
        path('M3 14v-2.500M6.300 14V9.500M9.700 14V6.500M13 14V2.500', ' stroke-width="2"'),
      ],
      [
        'call',
        'Call',
        'telephone voice handset',
        path(
          'M3.5 2H6l1.500 3.500-1.800 1.300a8 8 0 003.500 3.500l1.300-1.800L14 10v2.500a1.500 1.500 0 01-1.500 1.500A10.500 10.500 0 012 3.500 1.500 1.500 0 013.500 2z',
        ),
      ],
      ['signal', 'Wireless', 'wifi'],
      ['phone', 'Phone', 'mobile'],
      ['network', 'Network', 'topology'],
      ['satellite', 'Satellite', 'link'],
      ['globe', 'Internet', 'web'],
    ],
  ],
  [
    'Transportation',
    'transport mobility traffic roads public transit',
    [
      [
        'bus',
        'Bus',
        'public transport coach',
        path(
          'M3 3.500A1.500 1.500 0 014.500 2h7A1.500 1.500 0 0113 3.500v9H3zM3 8h10M4.500 12.500V14M11.500 12.500V14M1.500 5.500v2M14.500 5.500v2',
        ) + dots(5.3, 10.3, 10.7, 10.3),
      ],
      [
        'taxi',
        'Taxi',
        'cab ride hailing',
        path('M3 11.500H1.500V9L4 8.500l1.500-3h5l2.500 3 1.500.5v2.500H13M6 11.500h4M4 8.500h9M6.500 5.500v-2h3v2') +
          circle(4.5, 11.5, 1.5) +
          circle(11.5, 11.5, 1.5),
      ],
      [
        'bicycle',
        'Bicycle',
        'bike cycling',
        circle(3.8, 10.5, 2.8) +
          circle(12.2, 10.5, 2.8) +
          path('M3.800 10.500H8l2.500-4H6.300zM8 10.500l-2-5M5 5.500h2.500M12.200 10.500L10 4H8.500'),
      ],
      [
        'trafficlight',
        'Traffic light',
        'signal intersection',
        rect(5, 1.5, 6, 13, 2) + circle(8, 4.5, 1.3) + circle(8, 8, 1.3) + circle(8, 11.5, 1.3),
      ],
      ['road', 'Road', 'highway motorway lane', path('M5 2L2 14M11 2l3 12M8 2.500v2M8 7v2M8 11.500v2')],
      [
        'junction',
        'Junction',
        'crossroads intersection',
        path('M6 1.500V6H1.500M10 1.500V6h4.500M6 14.500V10H1.500M10 14.500V10h4.500'),
      ],
      [
        'bridge',
        'Bridge',
        'crossing span infrastructure',
        path(
          'M4.5 3v11M11.500 3v11M1.500 10h13M1.500 8c1.500-.5 2.500-2.500 3-5 .5 4 2 5.500 3.500 5.500s3-1.500 3.500-5.500c.5 2.500 1.500 4.500 3 5',
        ),
      ],
      [
        'signpost',
        'Signpost',
        'directions wayfinding',
        path('M8 1.500v13M3.500 3h8l2 1.750-2 1.750h-8zM12.500 8.500h-8l-2 1.750 2 1.750h8z'),
      ],
      ['parking', 'Parking', 'car park', rect(2, 2, 12, 12, 2) + path('M6 12V4.500h3A2.250 2.250 0 019 9H6')],
      ['ticket', 'Ticket', 'fare pass', path(ticketEdge + 'M10 4v1.500M10 7.250v1.500M10 10.500V12')],
      [
        'barrier',
        'Barrier',
        'toll gate boom',
        path('M2.5 14V6.500H5V14M1.500 14H6M5 7.500l9.500-3v2L5 9.500M8 6.600v1.900M11.200 5.600v1.900'),
      ],
      ['car', 'Car', 'vehicle'],
      ['train', 'Train', 'rail'],
      ['plane', 'Plane', 'air'],
      ['truck', 'Truck', 'freight'],
      ['route', 'Route', 'journey'],
    ],
  ],
  [
    'Utilities',
    'utility electricity gas water heat network operator',
    [
      [
        'smartmeter',
        'Smart meter',
        'metering consumption',
        path('M3 1.500h10v13H3zM5 4h6v3.500H5zM6.500 5.750h3') + circle(8, 11, 1.6),
      ],
      [
        'substation',
        'Substation',
        'transformer distribution',
        path(
          'M3 6h10v7.500H3zM5.500 6V3M8 6V3M10.500 6V3M4.500 2.500h2M7 2.500h2M9.500 2.500h2M5.500 13.500v1M10.500 13.500v1M8.500 7.500L7 10h2l-1.500 2.500',
        ),
      ],
      ['socket', 'Socket', 'outlet connection point', rect(2, 2, 12, 12, 2) + circle(8, 8, 3.8) + dots(6.5, 8, 9.5, 8)],
      [
        'tap',
        'Tap',
        'faucet drinking water',
        path('M1.5 5h7a3 3 0 013 3v1.500M1.500 8H8v1.500M7.500 9.500H12M5 5V3M3 3h4') + dots(9.75, 12.5),
      ],
      [
        'watertower',
        'Water tower',
        'reservoir supply',
        path(
          'M3.5 3h9v4.500a2 2 0 01-2 2h-5a2 2 0 01-2-2zM3 3l5-1.500L13 3M5.500 9.500L4 14.500M10.500 9.500l1.500 5M8 9.500v5M4.800 12h6.400',
        ),
      ],
      [
        'hydrant',
        'Hydrant',
        'fire water connection',
        path(
          'M5.5 14V6a2.500 2.500 0 015 0v8M4 14h8M4.500 6h7M8 3.500V2M5.500 9.500H4v-2h1.500M10.500 9.500H12v-2h-1.500',
        ) + circle(8, 9, 1.2),
      ],
      ['manhole', 'Manhole', 'sewer drain cover', circle(8, 8, 6.2) + path('M5.5 4.500v7M8 4v8M10.500 4.500v7')],
      [
        'radiator',
        'Radiator',
        'district heating heat',
        path('M2.5 4h11v8h-11zM5 4v8M7 4v8M9 4v8M11 4v8M3.500 12v2M12.500 12v2'),
      ],
      ['pylon', 'Pylon', 'grid transmission'],
      ['meter', 'Meter', 'dial reading'],
      ['zap', 'Electricity', 'power'],
      ['drop', 'Water', 'supply'],
      ['flame', 'Gas', 'heat'],
      ['pipe', 'Pipe', 'mains'],
      ['streetlamp', 'Street lamp', 'lighting'],
    ],
  ],
  [
    'Waste and recycling',
    'refuse circular economy disposal collection',
    [
      [
        'recycle',
        'Recycle',
        'recycling circular reuse',
        path(
          'M5.200 6.800l2.100-3.600a.8.8 0 011.400 0l1.800 3.100M10.900 4.100l-.4 2.200-2.100-.75M11.700 8.400l1.800 3.100a.8.8 0 01-.7 1.200H8.700M10.400 11.300l-1.700 1.400 1.700 1.400M6.300 12.700H3.200a.8.8 0 01-.7-1.200l1.400-2.400M1.800 9.850l2.100-.75.4 2.200',
        ),
      ],
      [
        'dumpster',
        'Dumpster',
        'skip container refuse',
        path(
          'M1.5 5h13L13 13.500H3zM2.500 5l1-2h9l1 2M5 13.500v1M11 13.500v1M5.500 7.500V11M8 7.500V11M10.500 7.500V11',
        ),
      ],
      [
        'sortingbins',
        'Sorting bins',
        'separation streams',
        path('M1.5 6H5v8H1.500zM6.250 6h3.500v8h-3.500zM11 6h3.500v8H11zM1.500 4H5M6.250 4h3.500M11 4h3.500'),
      ],
      ['trash', 'Bin', 'waste'],
      ['truck', 'Collection truck', 'refuse'],
      ['leaf', 'Organic', 'compost'],
      ['bottle', 'Bottle', 'glass deposit'],
    ],
  ],
  [
    'Water and wastewater',
    'water utility treatment sewage drinking water flood',
    [
      [
        'dam',
        'Dam',
        'reservoir barrier hydro',
        path('M6 2.500h2.500l4 12H6zM1.500 5.500H6M1.500 8.500h2.500M1.500 11.500h3M12.500 14.500h2'),
      ],
      [
        'wave',
        'Wave',
        'sea surface flood',
        path(
          'M1.5 11.500c2.500 0 3.500-2 3.500-4.500a4.500 4.500 0 018.500-2c-2-.8-4 .2-4 2.500 0 2.500 2 4 5 4M1.500 14.500h13',
        ),
      ],
      [
        'pump',
        'Pump',
        'pumping station',
        circle(7, 9, 4.5) + circle(7, 9, 1.2) + path('M7 4.500h7.500v3h-3.200M1.500 9h1M5.500 14.500h3'),
      ],
      [
        'clarifier',
        'Clarifier',
        'settling tank treatment',
        path('M1.5 4.500h13M2.500 4.500V9L8 13.500 13.500 9V4.500M8 2v8.500M5 10.500h6'),
      ],
      [
        'waterquality',
        'Water quality',
        'clean safe tested',
        path('M8 1.500s5 5 5 8.500a5 5 0 01-10 0c0-3.500 5-8.500 5-8.500zM5.800 9.800l1.600 1.600 2.800-3.200'),
      ],
      ['drop', 'Drop', 'water'],
      ['tap', 'Tap', 'drinking water'],
      ['pipe', 'Pipe', 'mains sewer'],
      ['valve', 'Valve', 'control'],
      ['watertower', 'Water tower', 'storage'],
      ['manhole', 'Manhole', 'sewer'],
      ['rain', 'Rain', 'stormwater'],
    ],
  ],
  [
    'Weather',
    'meteorology climate forecast conditions',
    [
      [
        'rain',
        'Rain',
        'precipitation shower',
        path(cloudTop + 'M5.500 12.500l-.7 2M8.300 12.500l-.7 2M11 12.500l-.7 2'),
      ],
      ['wind', 'Wind', 'gust breeze', path('M1.5 6h8a2 2 0 10-2-2M1.500 9.500h11a2 2 0 11-2 2M1.500 13h5')],
      [
        'snowflake',
        'Snowflake',
        'snow frost cold',
        path(
          'M8 1.500v13M2.400 4.750l11.200 6.500M2.400 11.250l11.200-6.500M6.500 2.500L8 4l1.500-1.500M6.500 13.500L8 12l1.500 1.500',
        ),
      ],
      ['storm', 'Storm', 'thunder lightning', path(cloudTop + 'M8.500 8L6.500 11.500H9l-1.500 3')],
      [
        'tornado',
        'Tornado',
        'cyclone twister extreme',
        path('M2 2.500h12M3.500 5.500h9M5.500 8.500h6M7 11.500h3.500M8.500 14.500h1'),
      ],
      [
        'sunrise',
        'Sunrise',
        'dawn daylight',
        path('M1.5 12h13M4 12a4 4 0 018 0M8 4.500v-2M2.800 6.800l1.300 1.300M13.200 6.800l-1.300 1.300M4.500 14.500h7'),
      ],
      ['sun', 'Sun', 'clear'],
      ['cloud', 'Cloud', 'overcast'],
      ['thermometer', 'Thermometer', 'temperature'],
      ['umbrella', 'Umbrella', 'rain'],
      ['drop', 'Humidity', 'moisture'],
    ],
  ],
];
