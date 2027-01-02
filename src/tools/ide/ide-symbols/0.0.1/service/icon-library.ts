/* More icons in the same 16px stroke style, and the portfolio the icon picker searches: category, then
   name:Label;search words. The icons of the domains are in icon-domains.ts. */
import { DOMAINS } from './icon-domains';
import { circle } from '../../../../../core/storage/text';

/* one icon the picker offers: its name in the icon set, its label, and the words it is found by */
export interface IconChoice {
  name: string;
  label: string;
  keywords: string;
}
export type IconGroup = [category: string, icons: IconChoice[]];

export const libraryIcons: Record<string, string> = {
  folderopen: '<path d="M1.5 12.500v-9H6l1.500 2h6v2M1.500 12.500l2-5H15l-2 5z"/>',
  package: '<path d="M2 5l6-3 6 3v6l-6 3-6-3zM2 5l6 3 6-3M8 8v6M5 3.500l6 3"/>',
  layers: '<path d="M8 2l6 3-6 3-6-3zM2 8l6 3 6-3M2 11l6 3 6-3"/>',
  grid: '<path d="M2 2h4.500v4.500H2zM9.500 2H14v4.500H9.500zM2 9.500h4.500V14H2zM9.500 9.500H14V14H9.500z"/>',
  tree: '<path d="M3 2.500h4v3H3zM9 6.500h4v3H9zM9 11h4v3H9zM5 5.500v7h4M5 8h4"/>',
  org: '<path d="M6 2h4v3H6zM1.500 11h4v3h-4zM10.500 11h4v3h-4zM8 5v3M3.500 11V8h9v3"/>',
  /* two bars, and the bands that flow from the one to the other */
  sankey:
    '<path d="M2.500 2v12M13.500 2v4.500M13.500 9v5M2.500 4c6 0 5-.500 11-.500M2.500 7.500c6 0 5 3.500 11 3.500M2.500 11.500c6 0 5 1 11 1"/>',
  bookmark: '<path d="M4 2h8v12.500L8 11l-4 3.500z"/>',
  star: '<path d="M8 1.800l1.900 3.900 4.300.6-3.100 3 .7 4.300L8 11.600l-3.800 2 .7-4.300-3.100-3 4.300-.6z"/>',
  flag: '<path d="M3.500 14.500V2M3.500 2.500h9l-2 3 2 3h-9"/>',
  pin:
    '<path d="M8 14.500S3.500 10 3.500 6.500a4.500 4.500 0 019 0C12.500 10 8 14.500 8 14.500z"/>' + circle(8, 6.5, 1.6),
  home: '<path d="M2 7.500L8 2l6 5.500M3.500 6.500V14h9V6.500M6.500 14v-4h3v4"/>',
  database:
    '<ellipse cx="8" cy="4" rx="5.5" ry="2"/><path d="M2.500 4v8c0 1.100 2.500 2 5.500 2s5.500-.9 5.500-2V4M2.500 8c0 1.100 2.500 2 5.500 2s5.500-.9 5.500-2"/>',
  table: '<path d="M2 3h12v10H2zM2 6.500h12M2 10h12M6 3v10"/>',
  columns: '<path d="M2 3h12v10H2zM6 3v10M10 3v10"/>',
  stream:
    '<path d="M1.500 4.500c2-2 4 2 6.500 0s4-2 6.500 0M1.500 8.500c2-2 4 2 6.500 0s4-2 6.500 0M1.500 12.500c2-2 4 2 6.500 0s4-2 6.500 0"/>',
  markup: '<path d="M5 4.500L1.500 8 5 11.500M11 4.500L14.500 8 11 11.500M9.500 3l-3 10"/>',
  hash: '<path d="M6 2L4.500 14M11.500 2L10 14M2.500 5.500H14M2 10.500h11.500"/>',
  key: circle(5, 11, 2.8) + '<path d="M7 9l6.500-6.500M11 5l2 2M9.300 6.700l1.500 1.500"/>',
  archive: '<path d="M2 3h12v3H2zM3 6v7.500h10V6M6.500 9h3"/>',
  cloud: '<path d="M4.500 12.500a3 3 0 01-.3-6 4 4 0 017.700-.8 3.400 3.400 0 01-.4 6.800z"/>',
  cloudup:
    '<path d="M4.500 12.500a3 3 0 01-.3-6 4 4 0 017.700-.8 3.400 3.400 0 01-.4 6.800zM8 11V7.500M6.500 9L8 7.500 9.500 9"/>',
  download: '<path d="M8 2v8M4.500 7L8 10.500 11.500 7M2.500 13.500h11"/>',
  upload: '<path d="M8 10.500v-8M4.500 6L8 2.500 11.500 6M2.500 13.500h11"/>',
  api: '<path d="M5 5.500L2 8l3 2.500M11 5.500L14 8l-3 2.500"/>' + circle(8, 8, 1.2),
  join: circle(6, 8, 4) + circle(10, 8, 4),
  sigma: '<path d="M12 3.500H4.500L9 8l-4.500 4.500H12"/>',
  sort: '<path d="M4.500 2.500v11M2.500 11.500l2 2 2-2M9 4h5.500M9 8h4M9 12h2.500"/>',
  transform: '<path d="M2 4.500h9M9 2.500l2 2-2 2M14 11.500H5M7 9.500l-2 2 2 2"/>',
  vector: '<path d="M2.500 13.500v-11M2.500 13.500h11M2.500 13.500l8-8M7.500 5.500h3v3"/>',
  split: '<path d="M2 8h4l3-4h4.500M6 8l3 4h4.500M12 2l2 2-2 2M12 10l2 2-2 2"/>',
  merge: '<path d="M2 4h4l3 4h4.500M2 12h4l3-4M12 6l2 2-2 2"/>',
  cycle: '<path d="M13 8a5 5 0 01-9 3M3 8a5 5 0 019-3M12.500 2v3h-3M3.500 14v-3h3"/>',
  route:
    circle(3.5, 12.5, 1.5) +
    circle(12.5, 3.5, 1.5) +
    '<path d="M5 12.500h5.500a2.250 2.250 0 000-4.500h-5a2.250 2.250 0 010-4.500H11"/>',
  queue: '<path d="M2 3h8v2.500H2zM2 7h8v2.500H2zM2 11h8v2.500H2zM12.500 4v7.500M11 10l1.500 1.500L14 10"/>',
  gate: '<path d="M2.500 14V4.500l5.500-2 5.500 2V14M2.500 8.500h11M8 2.500V14"/>',
  zap: '<path d="M9 1.500L3.500 9H8l-1 5.500L12.500 7H8z"/>',
  bell: '<path d="M4 11V7a4 4 0 018 0v4l1.500 1.500h-11zM6.500 14h3"/>',
  clock: circle(8, 8, 6.2) + '<path d="M8 4.500V8l2.500 1.500"/>',
  calendar: '<path d="M2 3.500h12v10H2zM2 6.500h12M5 2v3M11 2v3"/>',
  hourglass:
    '<path d="M4 2h8M4 14h8M4.500 2c0 3 3.500 4 3.500 6s-3.500 3-3.500 6M11.500 2c0 3-3.500 4-3.500 6s3.500 3 3.500 6"/>',
  network:
    circle(8, 3, 1.8) +
    circle(3, 12.5, 1.8) +
    circle(13, 12.5, 1.8) +
    '<path d="M8 4.800V8M8 8l-3.700 3.200M8 8l3.700 3.200"/>',
  balance: '<path d="M8 2v12M3 4.500h10M3 4.500L1.500 9h3zM13 4.500L11.500 9h3zM5.500 14h5"/>',
  gauge: '<path d="M2.500 11.500a6 6 0 1111 0M8 10.500l3-4"/>' + circle(8, 10.5, 1),
  wall: '<path d="M2 3h12v10H2zM2 6.300h12M2 9.700h12M6 3v3.300M10 6.300v3.400M6 9.700V13"/>',
  signal:
    '<path d="M2 6.500a9 9 0 0112 0M4 9a6 6 0 018 0M6 11.500a3 3 0 014 0"/><path d="M8 13.500h.01" stroke-width="2"/>',
  power: '<path d="M8 2v6M4.500 4.500a5 5 0 107 0"/>',
  terminal: '<path d="M1.500 3h13v10h-13zM4 6.500l2.500 2-2.500 2M8 10.500h3.500"/>',
  history: '<path d="M2.500 8a5.500 5.500 0 101.800-4M2.500 2.500V5H5M8 5v3.300l2 1.200"/>',
  pause: '<path d="M5.500 3v10M10.500 3v10"/>',
  stop: '<path d="M3.500 3.500h9v9h-9z"/>',
  truck: '<path d="M1.500 4h8v7h-8zM9.500 6.500h3l2 2.500v2h-5"/>' + circle(4.5, 12, 1.3) + circle(11.5, 12, 1.3),
  send: '<path d="M14 2L1.500 7l5 2 2 5zM6.500 9L14 2"/>',
  neural:
    circle(3, 4, 1.5) +
    circle(3, 12, 1.5) +
    circle(8, 8, 1.5) +
    circle(13, 4, 1.5) +
    circle(13, 12, 1.5) +
    '<path d="M4.200 5l2.600 2M4.200 11l2.600-2M9.200 7l2.600-2M9.200 9l2.600 2"/>',
  brain:
    '<path d="M8 3v10.500M8 4.500A2.500 2.500 0 003 5.500 2.500 2.500 0 002.500 10 2.500 2.500 0 008 11.500M8 4.500a2.500 2.500 0 015 1 2.500 2.500 0 01.5 4.500 2.500 2.500 0 01-5.500 1.500"/>',
  wand: '<path d="M2.500 13.500L10 6M12 2v2.500M10.750 3.250h2.500M13.500 7.500v2M12.500 8.500h2M5.500 2.500v2M4.500 3.500h2"/>',
  mic: '<path d="M6 3a2 2 0 014 0v4.500a2 2 0 01-4 0zM3.500 7.500a4.500 4.500 0 009 0M8 12v2.500"/>',
  atom:
    circle(8, 8, 1.2) +
    '<ellipse cx="8" cy="8" rx="6.500" ry="2.600"/><ellipse cx="8" cy="8" rx="6.500" ry="2.600" transform="rotate(60 8 8)"/><ellipse cx="8" cy="8" rx="6.500" ry="2.600" transform="rotate(120 8 8)"/>',
  bulb: '<path d="M5.500 10.500a4.500 4.500 0 115 0V12h-5zM6 14h4"/>',
  func: '<path d="M10.500 2.500c-2.200 0-2.700 1-2.700 3v5c0 2-.6 3-2.800 3M5 7.500h5.500"/>',
  variable:
    '<path d="M4 3c-1.500 1.500-2 3-2 5s.5 3.500 2 5M12 3c1.500 1.500 2 3 2 5s-.5 3.500-2 5M6 6l4 4M10 6l-4 4"/>',
  filecode: '<path d="M4 1.500h5l3 3v10H4zM9 1.500v3h3M7 8L5.500 9.500 7 11M9 8l1.500 1.500L9 11"/>',
  trend: '<path d="M1.500 12L6 7.500l3 3L14.500 5M10.500 5h4v4"/>',
  pie: '<path d="M7 3A5.500 5.500 0 1013 9H7z"/><path d="M9.500 1.500a5 5 0 015 5h-5z"/>',
  scatter:
    '<path d="M2 2v12h12"/>' + circle(6, 10, 1) + circle(8.5, 6.5, 1) + circle(11.5, 8.5, 1) + circle(12, 3.5, 1),
  kanban: '<path d="M2 2.500h3.500v11H2zM6.250 2.500h3.500v7h-3.500zM10.500 2.500H14v9h-3.500z"/>',
  timeline: '<path d="M1.500 8h13M4 6.500v-3h3M9.500 9.500v3H13"/>' + circle(4, 8, 1.5) + circle(9.5, 8, 1.5),
  mindmap:
    '<path d="M6.500 8H9.500M9.500 8c1.500 0 1-4 3-4M9.500 8c1.500 0 1 4 3 4M6.500 8c-1.500 0-1-4-3-4M6.500 8c-1.500 0-1 4-3 4"/>' +
    circle(8, 8, 1.6),
  depgraph:
    '<path d="M1.500 2.500h4v3h-4zM1.500 10.500h4v3h-4zM10.500 6.500h4v3h-4zM5.500 4h2.500v8H5.500M8 8h2.500M9 6.500L10.500 8 9 9.500"/>',
  cascade:
    '<path d="M1.500 1.500h5v4.500h-5zM9.500 5.750h5v4.500h-5zM1.500 10h5v4.500h-5zM6.500 3.750c2 0 1.500 4.250 3 4.250M6.500 12.250c2 0 1.500-4.250 3-4.250"/>' +
    circle(4, 3.75, 1) +
    circle(12, 8, 1) +
    circle(4, 12.25, 1),
  tension:
    circle(8, 8, 6.25) +
    '<path d="M8 1.750v12.500M2.600 4.900l10.800 6.200M2.600 11.100l10.800-6.200"/><path d="M8 4.500l3.200 1.700-.7 3.200L8 12.200 6 9.200l-1.200-3z"/>',
  /* a wheel for a topic: its middle, and the ring around it cut into segments */
  'socio-technical':
    circle(8, 8, 6.5) +
    circle(8, 8, 2.25) +
    '<path d="M8 1.500v4.250M8 10.250v4.250M1.500 8h4.250M10.250 8h4.250M3.400 3.400l3 3M9.600 9.600l3 3M12.600 3.400l-3 3M6.400 9.600l-3 3"/>',
  /* a path that goes on where another one was left */
  'path-dependence':
    '<path d="M2 8h3.500M7.500 8H14M11.500 5.500L14 8l-2.500 2.500M7 7l2.500-3.500M7 9l2.500 3.500M9 1.750l2 1.500M9 14.250l2-1.500"/>' +
    circle(6.5, 8, 1),
  /* somebody, and what they say of something */
  personas:
    circle(4.5, 7.5, 2) +
    '<path d="M1 14c0-2.500 1.500-3.750 3.500-3.750S8 11.500 8 14M8 2h6.500v5h-3.250L9.250 9V7H8z"/>',
  /* what the lines and shapes of a drawing mean */
  legend: '<path d="M2.500 3h3v3h-3zM2.500 10h3v3h-3zM8.500 4.500h5M8.500 11.500h5"/>',
  /* what holds something where it is: what falls towards a heavy thing */
  gravity:
    circle(8, 11, 3) +
    '<path d="M8 1.500V5.500M6.250 4L8 5.750 9.750 4M2.750 3.500v3.500M1.500 5.750L2.750 7 4 5.750M13.250 3.500v3.500M12 5.750L13.250 7l1.250-1.250"/>',
  /* the states of a door: in its frame, each open as far as it is */
  'door-wide':
    '<path d="M1.500 14.500H4.500M11.500 14.500h3M4.500 14.500v-13h7v13M4.500 1.500L1.750 3v10.250l2.750 1.250M6.500 8h5.500M10 6l2 2-2 2"/>',
  'door-open': '<path d="M1.500 14.500h13M4 14.500v-13h8v13M4 1.500l3 2.250v8.500L4 14.500"/>',
  'door-ajar': '<path d="M1.500 14.500h13M4 14.500v-13h8v13M4 1.500l6 1v11.250L4 14.500"/>' + circle(8.25, 8.25, 0.5),
  'door-shut': '<path d="M1.500 14.500h13M4 14.500v-13h8v13"/>' + circle(9.75, 8, 0.6) + '<path d="M6 4l4 0M6 12h4"/>',
  'door-untried':
    '<path d="M1.500 14.500h13M4 14.500v-13h8v13" stroke-dasharray="1.800 1.500"/>' + circle(9.75, 8, 0.6),
  'door-unknown':
    '<path d="M1.500 14.500h13M4 14.500v-13h8v13M6.500 6.250a1.500 1.500 0 1 1 2.200 1.300c-.5.300-.7.600-.7 1.200M8 10.750v.1"/>',
  goals:
    circle(8, 8, 2) +
    '<path d="M8 1.750a6.250 6.250 0 0 1 5.100 2.600M14.200 7.300a6.250 6.250 0 0 1-1.700 5.100M10.600 13.700a6.250 6.250 0 0 1-5.200 0M3.500 12.400a6.250 6.250 0 0 1-1.700-5.100M2.900 4.350A6.250 6.250 0 0 1 6.500 1.900"/>',
  hypecycle: '<path d="M1.500 13.500c2 0 2.500-11 4-11s1.500 8.500 3.500 8.500 2.500-3 5.500-3.500M1.500 14.500h13"/>',
  hypegraph:
    '<path d="M1.500 2.500h6l1.500 1.500-1.500 1.500h-6zM5 7h7.500L14 8.500 12.500 10H5zM2.500 11.500h5L9 13l-1.500 1.500h-5zM4.500 2.500v3M9 7v3"/>',
  sheet: '<path d="M2 2.500h12v11H2zM2 5.500h12M6.500 5.500v8M2 8.200h12M2 10.900h12"/>',
  wardley:
    '<path d="M2 1.500v12.500h12.500M4.500 4l4 3.500 4 4M8.500 7.500l3.500-2"/>' +
    circle(4.5, 4, 1.2) +
    circle(8.5, 7.5, 1.2) +
    circle(12.5, 11.5, 1.2) +
    circle(12.5, 5.2, 1.2),
  causalloop:
    '<path d="M3 6.500a5.200 5.200 0 019.500-2M13 9.500a5.200 5.200 0 01-9.500 2M12.800 2v2.800H10M3.200 14v-2.800H6"/>' +
    '<path d="M6.500 8h3M8 6.500v3"/>',
  /* a behavior tree: a rounded node at the top that runs in order, and its children under it, the last behind a wrapper */
  behavior:
    '<path d="M6.500 1.500h3a1.500 1.500 0 0 1 0 3h-3a1.500 1.500 0 0 1 0-3zM8 4.500v2M3 6.500h10M3 6.500v2M13 6.500v1.200M1.500 8.500h3v3h-3zM11.800 7.700h2.400l1 1.400-1 1.400h-2.400l-1-1.400zM13 10.500v1.500M11.500 12h3v2.500h-3z"/>',
  reqtree: '<path d="M2 2.500h5v3H2zM6 8h5v3H6zM9 12h5v2.500H9zM3.500 5.500v4H6M7.500 11v2.200H9"/>',
  map: '<path d="M1.500 4l4-1.500 5 2 4-1.500v9l-4 1.500-5-2-4 1.500zM5.500 2.500V12M10.500 4.500V14"/>',
  compass: circle(8, 8, 6.2) + '<path d="M10.500 5.500L9 9l-3.500 1.500L7 7z"/>',
  eyeoff:
    '<path d="M1.500 8S4 3.500 8 3.500 14.500 8 14.500 8 12 12.500 8 12.500 1.500 8 1.500 8zM2.500 2.500l11 11"/>',
  monitor: '<path d="M1.500 3h13v8h-13zM5.500 14h5M8 11v3"/>',
  phone: '<path d="M4.500 1.500h7v13h-7zM7.500 12.500h1"/>',
  sidebar: '<path d="M1.500 3h13v10h-13zM5.500 3v10"/>',
  button: '<path d="M1.500 5h13v6h-13zM5 8h6"/>',
  input: '<path d="M1.500 5h13v6h-13zM4 7v2"/>',
  toggle: '<path d="M5 4.500h6a3.500 3.500 0 010 7H5a3.500 3.500 0 010-7z"/>' + circle(11, 8, 1.7),
  cursor: '<path d="M3.500 2l9 5-4 1.200-1.500 4.300z"/>',
  image: '<path d="M2 3h12v10H2zM2 11l3.500-3.500 3 3 2-2L14 12"/>' + circle(10.5, 6, 1.2),
  video: '<path d="M2 3h12v10H2zM6.500 5.500v5L11 8z"/>',
  brush:
    '<path d="M13.500 2.500L7.500 8.500M5.500 9.500a2.200 2.200 0 012.200 2.200c0 1.500-1.500 2.300-4.700 2.300.8-.8.3-1.700.3-2.300a2.200 2.200 0 012.200-2.200z"/>',
  ruler: '<path d="M1.500 10.500l9-9 4 4-9 9zM4.500 7.500L6 9M6.500 5.500L8 7M8.500 3.500L10 5"/>',
  shapes: circle(5, 5, 3) + '<path d="M9 9h5v5H9zM2 14l2.500-4.500L7 14z"/>',
  text: '<path d="M3 4.500V3h10v1.500M8 3v10M6 13h4"/>',
  external: '<path d="M9.500 2.500h4v4M13.500 2.500l-6 6M11.500 9.500v4h-9v-9h4"/>',
  cart: '<path d="M1.500 2.500h2l1.800 7.500h7l1.200-5H4.500"/>' + circle(6, 12.8, 1) + circle(11.5, 12.8, 1),
  card: '<path d="M1.500 3.500h13v9h-13zM1.500 6.500h13M4 10h3"/>',
  coin:
    circle(8, 8, 6.2) +
    '<path d="M10 6.200c-.4-.8-1.100-1.200-2-1.200-1.200 0-2 .6-2 1.500 0 2.200 4 1 4 3.300 0 .9-.8 1.500-2 1.500-1 0-1.800-.5-2.200-1.300M8 3.800v8.400"/>',
  receipt: '<path d="M3.500 1.500h9v13l-1.500-1-1.500 1-1.500-1-1.500 1-1.500-1-1.500 1zM6 5h4M6 8h4"/>',
  approve: circle(8, 8, 6.2) + '<path d="M5 8.200l2.200 2.200L11 6"/>',
  reject: circle(8, 8, 6.2) + '<path d="M5.500 5.500l5 5M10.500 5.500l-5 5"/>',
  checklist:
    '<path d="M2 4l1.200 1.200L5.500 3M2 8.500l1.200 1.200 2.300-2.200M2 13l1.200 1.200 2.300-2.200M8 4.500h6M8 9h6M8 13.500h6"/>',
  shieldo: '<path d="M8 1.500l5.500 2v4c0 3.500-2.500 6-5.500 7-3-1-5.500-3.500-5.500-7v-4z"/>',
  unlock: '<path d="M4 7h8v6.500H4zM5.500 7V5a2.500 2.500 0 014.800-1"/>',
  certificate: circle(8, 6, 4) + '<path d="M5.500 9.300l-1 5.200L8 12.500l3.500 2-1-5.200"/>',
  bug: '<path d="M5 6.500a3 3 0 016 0V10a3 3 0 01-6 0zM5 5L3.500 3.500M11 5l1.500-1.500M5 8H2M14 8h-3M5 11l-2 1.500M11 11l2 1.500M8 6.500V13"/>',
  question:
    circle(8, 8, 6.2) + '<path d="M6.200 6.200a1.900 1.900 0 113 1.500c-.7.5-1.200.9-1.200 1.800M8 11.500h.01"/>',
  wrench:
    '<path d="M10 2.500a3.500 3.500 0 00-3.300 4.700L2.500 11.400l2.100 2.100 4.200-4.200A3.500 3.500 0 0013.500 6l-2.300 2.200-1.700-1.700 2.200-2.200a3.500 3.500 0 00-1.700-1.800z"/>',
  note: '<path d="M2.500 2.500h11v7l-4 4h-7zM13.500 9.500h-4v4"/>',
  quote: '<path d="M3 9.500c0-3 1-5 3.500-6M3 9.500h3v3H3zM9 9.500c0-3 1-5 3.500-6M9 9.500h3v3H9z"/>',
  clip: '<path d="M11.500 5.500l-5.200 5.200a1.500 1.500 0 01-2.100-2.100l5.700-5.700a2.500 2.500 0 013.500 3.500l-6.100 6.100"/>',
  mail: '<path d="M1.500 3.500h13v9h-13zM1.500 4L8 9l6.500-5"/>',
  megaphone: '<path d="M2 6.500v3h2.500l6 3.500V3l-6 3.500zM12.500 6a3 3 0 010 4M5 9.500l1 4h2"/>',
  users:
    circle(6, 5.5, 2.5) +
    '<path d="M1.500 13.500c.4-2.600 2-4 4.500-4s4.100 1.400 4.500 4M10.500 3.200a2.500 2.500 0 010 4.600M12 9.800c1.400.5 2.200 1.800 2.500 3.700"/>',
  badge:
    '<path d="M3 2.500h10v11H3z"/>' +
    circle(8, 6.5, 1.8) +
    '<path d="M5.500 11.500c.5-1.300 1.300-2 2.500-2s2 .7 2.500 2"/>',
  briefcase: '<path d="M2 5h12v8.500H2zM6 5V3h4v2M2 9h12"/>',
  building: '<path d="M3 14V2h7v12M10 6h3v8M1.500 14h13M5.500 5h2M5.500 8h2M5.500 11h2"/>',
  factory: '<path d="M2 14V7l4 2.500V7l4 2.500V3h3.500v11zM5 11.500h.01M8.500 11.500h.01"/>',
  pylon: '<path d="M8 1.500l-3 13M8 1.500l3 13M3 5h10M4.500 8.500h7M6 5l5 3.500M10 5L5 8.500"/>',
  meter: circle(8, 8, 6.2) + '<path d="M8 8.500l2.500-3.500M5 11.500h6"/>',
  sun:
    circle(8, 8, 2.8) +
    '<path d="M8 1.500V3M8 13v1.500M1.500 8H3M13 8h1.500M3.400 3.400l1 1M11.600 11.600l1 1M3.400 12.600l1-1M11.600 4.400l1-1"/>',
  drop: '<path d="M8 2s4.500 4.800 4.500 8a4.500 4.500 0 01-9 0C3.500 6.800 8 2 8 2z"/>',
  leaf: '<path d="M3 13c0-6 3-10 10.500-10.500C13.500 9 10 13 4.500 12M3 13l5-5.500"/>',
  flame:
    '<path d="M8 1.500c.5 3 4 4.500 4 8a4 4 0 01-8 0c0-1.500.8-2.500 1.500-3.500.3 1.200 1 1.800 1.500 2 0-2.500.5-4.500 1-6.500z"/>',
  heart: '<path d="M8 13.500S2 9.800 2 5.800A3.200 3.200 0 018 4.300a3.200 3.200 0 016 1.500c0 4-6 7.700-6 7.700z"/>',
  cross: '<path d="M6 2h4v4h4v4h-4v4H6v-4H2V6h4z"/>',
  camera: '<path d="M1.500 4.500h3l1-1.500h5l1 1.500h3V13h-13z"/>' + circle(8, 8.5, 2.5),
  copy: '<path d="M5.500 5.500h8v8h-8zM10.500 5.500v-3h-8v8h3"/>',
  save: '<path d="M2.500 2.500H11l2.500 2.500v8.500h-11zM5 2.500V6h5V2.500M5 13.500v-4h6v4"/>',
  share:
    circle(4, 8, 1.8) +
    circle(12, 3.5, 1.8) +
    circle(12, 12.5, 1.8) +
    '<path d="M5.600 7.100l4.800-2.700M5.600 8.900l4.800 2.700"/>',
  trash: '<path d="M2.500 4h11M6 4V2.500h4V4M4 4l.7 10h6.600L12 4M6.500 6.500v5M9.500 6.500v5"/>',
};

const portfolio: Array<[category: string, icons: string]> = [
  [
    'Structure',
    'cube:Solution;project product box|folder:Folder;group directory|folderopen:Open folder;directory group|package:Package;bundle module library|layers:Layers;stack tiers levels|grid:Grid;tiles modules matrix|tree:Hierarchy;tree structure outline|org:Organization chart;org structure reporting|puzzle:Component;plugin extension part|tagi:Tag;label category|bookmark:Bookmark;saved marker|star:Star;favorite important|flag:Flag;milestone marker|pin:Pin;location place|home:Home;start landing',
  ],
  [
    'Data',
    'inbox:Inbox;ingestion intake landing|database:Database;db storage sql store|table:Table;dataset rows records|columns:Columns;fields attributes|stream:Stream;waves streaming events kafka|braces:Schema;json object structure|markup:Markup;xml html tag|list:List;vocabulary enumeration terms|hash:Hash;id number identifier|key:Key;secret credential|archive:Archive;backup cold storage|cloud:Cloud;hosted saas|cloudup:Cloud upload;sync publish|download:Download;import ingest|upload:Upload;export|plug:Connector;source adapter plug|api:API;endpoint rest webhook service|link:Link;reference relation url|join:Join;merge overlap venn|sigma:Aggregate;sum total sigma|sort:Sort;order rank|filter:Filter;funnel where|transform:Transform;convert map exchange swap|vector:Vector;embedding axis dimension',
  ],
  [
    'Flow and delivery',
    'flow:Pipeline;flow steps process|sankey:Sankey;flows quantities bands energy money|split:Split;branch fork route|door-wide:Door wide open;path taken entrance|door-open:Open door;opened access entrance|door-ajar:Door ajar;door opened a little|door-shut:Shut door;closed door never opened|door-untried:Untried door;door nobody tried missed|door-unknown:Unknown door;door question future undecided|merge:Merge;combine|cycle:Cycle;loop refresh sync retry|route:Route;path journey|queue:Queue;backlog buffer|gate:Gate;approval checkpoint|zap:Trigger;event lightning fast|bell:Alert;notification bell|clock:Schedule;time clock|calendar:Calendar;date planning|hourglass:Hourglass;wait timeout duration|rocket:Release;launch deploy rocket|server:Server;environment host machine|network:Network;topology nodes cluster|balance:Balance;scales load balancer compare|gauge:Gauge;performance speed|wall:Firewall;wall barrier|signal:Signal;wifi wireless connectivity|power:Power;on off switch|terminal:Terminal;console shell command|branch:Branch;git version|commit:Commit;change revision|history:History;log audit versions|play:Run;start play|pause:Pause;hold|stop:Stop;halt end|truck:Delivery;shipping logistics truck|send:Send;publish submit outbox',
  ],
  [
    'Modeling and AI',
    'graph:Ontology;model relations graph|neural:Neural network;model layers deep learning|brain:Brain;intelligence reasoning|sparkle:AI;generate magic sparkle|wand:Wand;assist automate|chip:Model;processor cpu compute chip|bot:Agent;robot assistant bot|chat:Prompt;conversation message chat|mic:Microphone;voice speech audio|beaker:Experiment;evaluation lab test beaker|atom:Atom;science physics core|bulb:Light bulb;idea insight suggestion|func:Function;formula lambda|variable:Variable;parameter placeholder|code:Code;query script source|filecode:Code file;script source|notebook:Notebook;analysis jupyter',
  ],
  [
    'Analysis',
    'chart:Bar chart;dashboard metrics|trend:Trend;line growth kpi|pie:Pie chart;share distribution|scatter:Scatter plot;correlation points|kanban:Board;kanban columns status|timeline:Timeline;roadmap milestones|mindmap:Mind map;ideas branches brainstorm|depgraph:Dependency graph;depends order blocked|cascade:Cascading dependency graph;cascade failure knockout impact|tension:Tension graph;wicked problem stakeholders conflict wishes trade-off|socio-technical:Socio-technical configuration;wheel rings segments topics aspects infrastructure regulations norms shared|path-dependence:Path dependency graph;path dependence lock-in history alternatives transition|personas:Target audience personas;persona audience opinion stakeholder customer|gravity:Gravity;pull hold inertia weight|legend:Legend;key explanation of symbols|goals:SDG evaluation;sustainable development goals targets sustainability|hypecycle:Hype cycle;expectations maturity trends|hypegraph:Hype cycle graph;trends phases time|sheet:Knowledge table;rows properties views|wardley:Wardley map;value chain evolution strategy|causalloop:Causal loop;feedback reinforcing balancing system|reqtree:Requirements;hierarchy goals specification|behavior:Behavior tree;agent instructions behavior|map:Map;geography region area|compass:Compass;navigate direction explore|target:Target;goal objective focus|eye:Eye;view watch monitor observe|eyeoff:Hidden;private invisible|search:Search;find lookup',
  ],
  [
    'Web and interface',
    'globe:Globe;portal web site internet|window:Web page;browser screen window|monitor:Monitor;desktop display screen|phone:Phone;mobile app device|sidebar:Sidebar;navigation panel|canvas:Layout;sections blocks canvas|button:Button;action click|input:Input;field form textbox|toggle:Toggle;switch setting option|cursor:Cursor;pointer interaction|image:Image;picture photo media|video:Video;player film media|palette:Palette;theme colors|brush:Brush;style paint design|ruler:Ruler;measure spacing size|shapes:Shapes;elements geometry|text:Text;typography heading font|external:External link;open outbound|cart:Cart;shop order basket commerce|card:Card;payment credit billing|coin:Coin;money price cost tariff|receipt:Receipt;invoice bill',
  ],
  [
    'Quality and security',
    'check:Check;test passed done|approve:Approved;accepted valid ok|reject:Rejected;denied failed invalid|checklist:Checklist;procedure steps todo|clipboard:Clipboard;procedure audit task|shield:Shield check;security compliance protected|shieldo:Shield;guard safe security|lock:Lock;access private secure|unlock:Unlock;open public|certificate:Certificate;award compliance badge|bug:Bug;defect issue|warning:Warning;caution risk|error:Error;problem failure|info:Information;note about|question:Question;help unknown faq|wrench:Wrench;tool maintenance fix|gear:Gear;settings configuration|props:Sliders;parameters tune options',
  ],
  [
    'Documents and people',
    'book:Book;documentation manual guide|doc:Document;page text|file:File;blank|note:Note;sticky memo remark|quote:Quote;citation reference|clip:Attachment;paperclip|edit:Pencil;write draft edit|mail:Mail;email letter|megaphone:Megaphone;announce communication campaign|user:Person;user account profile|users:Team;people group users|badge:Identity badge;id role|briefcase:Briefcase;business work portfolio|building:Building;company office|factory:Factory;industry plant production',
  ],
  [
    'Actions',
    'camera:Camera;photo capture|copy:Copy;duplicate clone|save:Save;store disk|share:Share;distribute|trash:Trash;delete remove bin',
  ],
];
const choice = (name: string, label: string, words: string, category: string): IconChoice => ({
  name,
  label,
  keywords: (name + ' ' + label + ' ' + words + ' ' + category).toLowerCase(),
});
/* the general categories, which every kind of solution uses */
export const GENERAL: IconGroup[] = portfolio.map(([category, listed]) => [
  category,
  listed.split('|').map(entry => {
    const [name, rest] = entry.split(':') as [string, string];
    const [label, keywords] = rest.split(';') as [string, string];
    return choice(name, label, keywords, category);
  }),
]);
/* one category per domain, by name */
export const BY_DOMAIN: IconGroup[] = DOMAINS.map(([domain, words, icons]) => [
  domain,
  icons.map(([name, label, keywords]) => choice(name, label, keywords, domain + ' ' + words)),
]);
export const ICONSET: IconGroup[] = [...GENERAL, ...BY_DOMAIN];
/* how many different icons there are: a domain also offers icons of other categories */
export const ICON_COUNT = new Set(ICONSET.flatMap(group => group[1].map(choice => choice.name))).size;
for (const [, , icons] of DOMAINS) {
  for (const [iconName, , , drawing] of icons) {
    if (drawing) {
      libraryIcons[iconName] = drawing;
    }
  }
}
