/* The drawings of the kinds of places and of the ways to travel, as Plicea's icons are drawn: 16 wide, in lines. */
export const DRAWN: Readonly<Record<string, string>> = {
  binoculars: '<path d="M2 12.5V8l1.5-4.5h2L6.5 8v4.5zM9.5 12.5V8l1-4.5h2L14 8v4.5zM6.5 8.5h3"/>',
  lighthouse:
    '<path d="M6 14.5l1-8h2l1 8M5 14.5h6M6.5 4h3v2.5h-3zM6.5 4L8 2.5 9.5 4M4 4.5l-2-.5M4 6l-2 .5M12 4.5l2-.5M12 6l2 .5M6.500 10.5h3"/>',
  car: '<path d="M3 11H1.5V8.5L4 8l1.5-3h5L13 8l1.5.5V11H13M6 11h4M4 8h9"/><circle cx="4.5" cy="11" r="1.5"/><circle cx="11.5" cy="11" r="1.5"/>',
  sailboat: '<path d="M8 1.5V11M8 2.5l5 8.5H8M8 4.5L4 11h4M2 12.5h12l-1.5 2h-9z"/>',
  helicopter:
    '<path d="M2.5 3h11M8 3v2M4.5 5H9a4 4 0 014 4v1.5H7.5l-3-3zM4.5 6.5h-3M1.5 5v3M5.5 13H13M8 10.5V13M11 10.5V13M9.5 5v2.5H13"/>',
  paw: '<path d="M8 8.5c2 0 3.5 2 3.5 3.500s-1 2-2 2c-.8 0-1-.4-1.5-.4s-.7.4-1.5.4c-1 0-2-.5-2-2S6 8.5 8 8.5z"/><ellipse cx="3.5" cy="7.2" rx="1.1" ry="1.5"/><ellipse cx="6.2" cy="4" rx="1.1" ry="1.6"/><ellipse cx="9.8" cy="4" rx="1.1" ry="1.6"/><ellipse cx="12.5" cy="7.2" rx="1.1" ry="1.5"/>',
  anchor: '<circle cx="8" cy="3.5" r="1.7"/><path d="M8 5.2V14M5 7.5h6M2.5 9.5C2.5 12 5 14 8 14s5.5-2 5.5-4.5"/>',
  cart: '<path d="M1.5 2.5h2l1.8 7.5h7l1.2-5H4.4"/><circle cx="6" cy="12.5" r="1.1"/><circle cx="11.5" cy="12.5" r="1.1"/>',
  gem: '<path d="M4.5 2.500h7L14 6l-6 7.500L2 6zM2 6h12M6 6l2 7.500L10 6M4.5 2.5L6 6l2-3.5L10 6l1.5-3.5"/>',
  flag: '<path d="M3.5 14.5v-12M3.5 3h8.5l-2 3 2 3H3.5"/>',
  home: '<path d="M2 8l6-5.5L14 8M3.5 7v6.500h9V7M6.500 13.5v-4h3v4"/>',
  sparkle: '<path d="M8 1.500l1.600 4.900 4.900 1.600-4.900 1.600L8 14.500 6.400 9.600 1.500 8l4.900-1.600z"/>',
  boot: '<path d="M5 2h4v6.500l4.500 2V13h-10V9.500L5 8zM3.500 13v1.500h10V13M9 5.500H7.500"/>',
  mountain: '<path d="M1.500 13.5L6 4.500l2.500 4.500 1.500-2.500 4.500 7zM4.700 7.500h2.800"/>',
  route:
    '<circle cx="3.5" cy="12.5" r="1.5"/><circle cx="12.5" cy="3.5" r="1.5"/><path d="M5 12.500h5a2.500 2.500 0 000-5H6a2.500 2.500 0 010-5h5"/>',
  star: '<path d="M8 1.800l1.900 4 4.300.6-3.100 3 .7 4.300L8 11.600l-3.800 2.100.7-4.300-3.100-3 4.300-.6z"/>',
  compass: '<circle cx="8" cy="8" r="6.2"/><path d="M10.500 5.500L9 9l-3.500 1.500L7 7z"/>',
  layers: '<path d="M8 2L2 5.500l6 3.500 6-3.500zM2 8.500L8 12l6-3.500M2 11.500L8 15l6-3.500"/>',
  north: '<path d="M8 1.500l3 6.500H5zM8 14.500L5 8h6z"/>',
};
