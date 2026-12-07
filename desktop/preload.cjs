/* What the desktop app adds to a page of the program while its window has no title bar (main.cjs, OVERLAY): a strip
   along the top that moves the window where the page has no header of the IDE, the button of the app's menu at the
   right end of the header or the strip, and the colours of the header, which the window buttons over it take. It
   runs in a world of its own beside the page's scripts and reads nothing of the page but its header's colours. */
const { ipcRenderer } = require('electron');

const OVERLAY = process.argv.includes('--plicea-overlay');

/* a colour as #rrggbb, from what getComputedStyle says (rgb() or rgba()); nothing for a transparent one */
function hex(colour) {
  const parts = /rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)(?:[,\s/]+([\d.]+))?/.exec(colour ?? '');
  if (!parts || (parts[4] !== undefined && Number(parts[4]) === 0)) return undefined;
  return (
    '#' +
    parts
      .slice(1, 4)
      .map(part => Number(part).toString(16).padStart(2, '0'))
      .join('')
  );
}

/* the colours behind and of the header, or of the page where it has none */
function colours() {
  const header = document.querySelector('.titlebar');
  const from = shows(header) && hex(getComputedStyle(header).backgroundColor) ? header : document.body;
  if (!from) return;
  const style = getComputedStyle(from);
  const color = hex(style.backgroundColor) ?? hex(getComputedStyle(document.documentElement).backgroundColor);
  const symbolColor = hex(style.color);
  if (color && symbolColor) return { color, symbolColor };
}

let said = '';
function sayColours() {
  const now = colours();
  if (!now || JSON.stringify(now) === said) return;
  said = JSON.stringify(now);
  ipcRenderer.send('plicea:colours', now);
}

/* the button of the app's menu: three dots, drawn here, since the window has no menu bar */
function menuButton() {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'plicea-app-menu';
  button.title = 'Plicea app: open a folder, the start code';
  button.setAttribute('aria-label', 'Plicea app menu');
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('width', '16');
  svg.setAttribute('height', '16');
  svg.setAttribute('viewBox', '0 0 16 16');
  for (const y of [3.5, 8, 12.5]) {
    const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    dot.setAttribute('cx', '8');
    dot.setAttribute('cy', String(y));
    dot.setAttribute('r', '1.1');
    dot.setAttribute('fill', 'currentColor');
    svg.appendChild(dot);
  }
  button.appendChild(svg);
  button.addEventListener('click', () => {
    const box = button.getBoundingClientRect();
    ipcRenderer.send('plicea:menu', { x: box.left, y: box.bottom });
  });
  return button;
}

/* whether the IDE's header shows: a page with the IDE's layout has it hidden until its view shows (the set-up of the
   administration portal shows a form first) */
const shows = element => !!element && element.getBoundingClientRect().height > 0;

function decorate() {
  if (!OVERLAY || document.querySelector('.plicea-app-menu')) return;
  const header = document.querySelector('.titlebar');
  if (header) header.appendChild(menuButton());
  /* the strip moves the window while no header of the IDE shows, and gives way to it once it does */
  const strip = document.createElement('div');
  strip.className = 'plicea-drag';
  strip.appendChild(menuButton());
  document.body.appendChild(strip);
  const place = () => {
    strip.hidden = shows(header);
    sayColours();
  };
  place();
  if (header) new ResizeObserver(place).observe(header);
  /* a change of theme changes the header's colours: the theme is data-theme of the page's root (prefs.ts,
     applyPrefs), or the system's where it names none */
  new MutationObserver(sayColours).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', sayColours);
}

if (OVERLAY) {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', decorate);
  else decorate();
}
