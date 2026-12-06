/* The sixteen figures of the avatars of a collaboration (spec 102, FR-037), drawn as the icon set is: 16 px strokes,
   kept as the text an SVG has. Each is a simple head, told apart by its ears, its marks and its outline. */
const ring = (x: number, y: number, r: number): string => `<circle cx="${x}" cy="${y}" r="${r}"/>`;
const eyes = (y = 8.5, apart = 2.2): string => ring(8 - apart, y, 0.45) + ring(8 + apart, y, 0.45);

export const FIGURE_ICONS: Readonly<Record<string, string>> = {
  cat: '<path d="M3 13.5V3l3 2.5h4L13 3v10.5z"/>' + eyes(8.5) + '<path d="M7 11h2l-1 1z"/>',
  dog: ring(8, 9, 4.8) + '<path d="M4 5.5L2 3v6l1.8 1M12 5.5L14 3v6l-1.8 1"/>' + eyes(8) + '<path d="M7 11h2"/>',
  fox: '<path d="M2 2.5l2.5 5.5L8 14l3.5-6L14 2.5 10.5 5h-5z"/>' + eyes(7.5, 2),
  owl:
    ring(5.5, 7, 2) +
    ring(10.5, 7, 2) +
    '<path d="M3 3.5l2 1.5M13 3.5l-2 1.5M3 9v2.5L8 14.5l5-3V9M7.3 9.5L8 11l.7-1.5"/>',
  bear: ring(8, 9, 5) + ring(3.8, 4.2, 1.6) + ring(12.2, 4.2, 1.6) + eyes(8.2) + ring(8, 11, 1.2),
  rabbit:
    ring(8, 10.5, 4) +
    '<path d="M6 6.8C5 3.5 5.5 1.5 6.3 1.5S7.3 4 7.2 6.6M10 6.8c1-3.3.5-5.3-.3-5.3s-1 2.5-.9 5.1"/>' +
    eyes(10),
  panda:
    ring(8, 9, 5) +
    ring(3.7, 4.3, 1.4) +
    ring(12.3, 4.3, 1.4) +
    '<ellipse cx="5.8" cy="8.5" rx="1.2" ry="1.5"/><ellipse cx="10.2" cy="8.5" rx="1.2" ry="1.5"/><path d="M7.3 11.5h1.4"/>',
  koala:
    ring(8, 9.5, 4.2) +
    ring(3.2, 6, 2.2) +
    ring(12.8, 6, 2.2) +
    eyes(8.5, 1.8) +
    '<ellipse cx="8" cy="11" rx="1" ry="1.4"/>',
  tiger:
    ring(8, 9, 5) +
    '<path d="M8 4v2M5.5 4.8l.8 1.6M10.5 4.8l-.8 1.6M3 9h2M11 9h2"/>' +
    eyes(8.5) +
    '<path d="M7 11.5L8 12.3l1-.8"/>',
  lion:
    ring(8, 8.5, 3.3) +
    '<path d="M8 1.5l1.6 1.5 2.2-.4.3 2.2 1.9 1.2-1 2 1 2-1.9 1.2-.3 2.2-2.2-.4L8 15.5 6.4 14l-2.2.4-.3-2.2L2 11l1-2-1-2 1.9-1.2.3-2.2 2.2.4z"/>' +
    eyes(8, 1.3),
  penguin:
    '<path d="M8 1.5c-3 0-4.5 3-4.5 6.5S5 14.5 8 14.5s4.5-3 4.5-6.5S11 1.5 8 1.5zM6 6c-1 1-1 6 2 7 3-1 3-6 2-7-1-.6-3-.6-4 0z"/>' +
    '<path d="M7.3 7.5L8 8.4l.7-.9z"/>',
  frog:
    ring(5, 4.5, 2) +
    ring(11, 4.5, 2) +
    '<path d="M3.2 5.8C1.8 8 2 13.5 8 13.5s6.2-5.5 4.8-7.7M5.5 10.5c1.5 1 3.5 1 5 0"/>',
  turtle:
    '<path d="M3 10.5a5 5 0 0110 0zM2 10.5h12M6 10.5V8l2-1.5 2 1.5v2.5M13 9.5l1.5-.5M4 12.5l-.5 1.5M12 12.5l.5 1.5"/>' +
    ring(14.2, 8.2, 0.3),
  whale:
    '<path d="M1.5 9.5c0 3 2.5 4.5 6 4.5 4 0 6-2.5 6.5-5.5l1-2.5-2.5 1.5c-1-2-3-3-5.5-3-3.5 0-5.5 2-5.5 5zM5 3.5c0-1 .5-2 1.5-2M5 3.5c0-1-.5-2-1.5-2"/>' +
    ring(5, 9, 0.45),
  bee: '<ellipse cx="8" cy="9.5" rx="4" ry="5"/><path d="M4.2 8h7.6M4.2 11h7.6M6 4.8C4 2 2 3 3 5.5M10 4.8C12 2 14 3 13 5.5"/>',
  hedgehog: '<path d="M2 12.5h10l2-2-2-1 .5-2-2-.3-.3-2-1.7.8L7 4.5l-1 1.6-2-.6V7.5L2 8l1 2z"/>' + ring(11, 10, 0.4),
};
