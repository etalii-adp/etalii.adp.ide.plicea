/* A drawing for each of the 17 goals, in one line and one colour. They are our own: they borrow the subject of the icons
   of the United Nations and neither their drawing nor their colours, which may only be used whole and as they are. */
const DRAWINGS: readonly string[] = [
  '<circle cx="5" cy="4.5" r="1.7"/><circle cx="11" cy="4.5" r="1.7"/><circle cx="8" cy="8.7" r="1.2"/><path d="M2.5 13.5v-4a2.5 2.5 0 0 1 3.3-2.3M13.5 13.5v-4a2.5 2.5 0 0 0-3.3-2.3M6.2 14v-1a1.8 1.8 0 0 1 3.6 0v1"/>',
  '<path d="M2 8h12a6 6 0 0 1-4 5.5H6A6 6 0 0 1 2 8zM5.5 5.5c-1-1.2 1-1.8 0-3M8.2 5.5c-1-1.2 1-1.8 0-3M10.9 5.5c-1-1.2 1-1.8 0-3"/>',
  '<path d="M8 13.5C3.5 10.5 2 8.3 2 6a3 3 0 0 1 6-1 3 3 0 0 1 6 1c0 2.3-1.5 4.5-6 7.5zM4 8h2l1-2 1.5 3.5 1-1.5H12"/>',
  '<path d="M8 4.5C6.5 3.3 4.5 3 2 3v9c2.5 0 4.5.300 6 1.5 1.5-1.2 3.5-1.5 6-1.5V3c-2.5 0-4.5.300-6 1.5zM8 4.5v9"/>',
  '<circle cx="7" cy="8" r="3.7"/><path d="M5.6 7.2h2.8M5.6 9h2.8M7 11.7v3M5.5 13.3h3M9.7 5.3l3.3-3.3M10.3 2H13v2.7"/>',
  '<path d="M3 2.5h10l-1.2 11H4.2zM8 5.5c1.3 1.6 2 2.6 2 3.6a2 2 0 0 1-4 0c0-1 .700-2 2-3.6z"/>',
  '<circle cx="8" cy="8" r="3"/><path d="M8 1.5v1.7M8 12.8v1.7M1.5 8h1.7M12.8 8h1.7M3.4 3.4l1.2 1.2M11.4 11.4l1.2 1.2M3.4 12.6l1.2-1.2M11.4 4.6l1.2-1.2"/>',
  '<path d="M2.5 13.5V11M6 13.5V9M9.5 13.5v-3M13 13.5V7M2 7.5l3.5-3 3 2L13.5 2M10.5 2h3v3"/>',
  '<path d="M8 1.5l3 1.7v3.4L8 8.3 5 6.6V3.2zM4.8 7.6l3 1.7v3.4l-3 1.7-3-1.7V9.3zM11.2 7.6l3 1.7v3.4l-3 1.7-3-1.7V9.3z"/>',
  '<path d="M5.5 6.7h5M5.5 9.3h5M8 1.5v2.7M6.7 2.8L8 1.5l1.3 1.3M8 14.5v-2.7M6.7 13.2L8 14.5l1.3-1.3M1.5 8h1.7M2.7 6.8L1.5 8l1.2 1.2M14.5 8h-1.7M13.3 6.8L14.5 8l-1.2 1.2"/>',
  '<path d="M1.5 13.5h13M2.5 13.5V8h3.5v5.5M6 13.5v-11h4.5v11M10.5 13.5v-7h3v7M7.7 5h1M7.7 7.5h1M7.7 10h1"/>',
  '<path d="M8 8C6.5 5.8 5.5 5 4.2 5a3 3 0 0 0 0 6C5.5 11 6.5 10.2 8 8s2.5-3 3.8-3a3 3 0 0 1 2.7 4.3M14.8 7.2l-.300 2.2-2.2-.300"/>',
  '<path d="M1.5 8C3 5 5.3 3.5 8 3.5S13 5 14.5 8C13 11 10.7 12.5 8 12.5S3 11 1.5 8z"/><circle cx="8" cy="8" r="2.7"/><path d="M5.5 7.3c1.2.500 1.8-.300 2.7.200s1.3 1.2 2.3.900"/>',
  '<path d="M2 6.5c2-2.3 5.5-2.7 8.5.500l3-2v5l-3-2C7.5 11 4 9.5 2 6.5zM5 6.3h.010M1.5 13c1.3-1 2.3-1 3.5 0s2.2 1 3.5 0 2.2-1 3.5 0"/>',
  '<path d="M8 14V7.5M8 10.5l2-1.7M4.5 10.5a3 3 0 0 1-.800-5.7 4.3 4.3 0 0 1 8.6 0 3 3 0 0 1-.800 5.7zM3 14h10"/>',
  '<path d="M8 2v11.5M5 13.5h6M3 4.5h10M3.5 4.5L1.5 9h4zM12.5 4.5l-2 4.5h4zM1.5 9a2 2 0 0 0 4 0M10.5 9a2 2 0 0 0 4 0"/>',
  '<circle cx="8" cy="5.2" r="3.2"/><circle cx="5.3" cy="9.8" r="3.2"/><circle cx="10.7" cy="9.8" r="3.2"/>',
];

/** The drawing of a goal, as what is inside an svg of 16 by 16. */
export const drawingOf = (goal: number): string => DRAWINGS[goal - 1] ?? '';
