/* What the desktop app adds to a page of the program: pliceaApp, by which the menus of the IDE and the administration
   portal know they run in the app and ask it for what it alone does (src/core/client/portal/ide/app/app.ts), and, while the
   window has no title bar (main.mjs, OVERLAY), a strip along the top that moves the window where the page has no
   header of the IDE, and the colours of the header, which the window buttons over it take. It runs in a world of its
   own beside the page's scripts and reads nothing of the page but its header's colours. */
/* oxlint-disable-next-line typescript/no-require-imports, import/no-commonjs -- Electron runs the preload script of a sandboxed window as CommonJS alone */
const { contextBridge, ipcRenderer } = require('electron');

const OVERLAY = process.argv.includes('--plicea-overlay');

/* the commands of the app the page's menus may ask for; main.mjs does each and knows no other */
contextBridge.exposeInMainWorld('pliceaApp', {
  platform: process.platform,
  /* a website bookmark shows websites that refuse to be framed elsewhere (framing.mjs) */
  framesAnyWebsite: true,
  run: command => ipcRenderer.send('plicea:run', String(command)),
  /* what is known of a newer version (updates.mjs): now, and each time it changes */
  update: () => ipcRenderer.invoke('plicea:update'),
  onUpdate: told => {
    ipcRenderer.removeAllListeners('plicea:update');
    ipcRenderer.on('plicea:update', (_event, state) => told(state));
  },
  /* how often to look for one, in minutes, from the Settings */
  updateEvery: minutes => ipcRenderer.send('plicea:update-every', Number(minutes)),
  /* Open In of the File System view: a file or folder of a project shown in the computer's file manager, or opened
     with the program the computer opens it with; each answers why it was not, or nothing */
  reveal: path => ipcRenderer.invoke('plicea:reveal', String(path)),
  openPath: path => ipcRenderer.invoke('plicea:open-path', String(path)),
});

/* a colour as #rrggbb, from what getComputedStyle says (rgb() or rgba()); nothing for a transparent one */
function hex(colour) {
  const parts = /rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)(?:[,\s/]+([\d.]+))?/.exec(colour ?? '');
  if (!parts || (parts[4] !== undefined && Number(parts[4]) === 0)) {
    return undefined;
  }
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
  if (!from) {
    return;
  }
  const style = getComputedStyle(from);
  const color = hex(style.backgroundColor) ?? hex(getComputedStyle(document.documentElement).backgroundColor);
  const symbolColor = hex(style.color);
  if (color && symbolColor) {
    return { color, symbolColor };
  }
}

let said = '';
function sayColours() {
  const now = colours();
  if (!now || JSON.stringify(now) === said) {
    return;
  }
  said = JSON.stringify(now);
  ipcRenderer.send('plicea:colours', now);
}

/* whether the IDE's header shows: a page with the IDE's layout has it hidden until its view shows (the set-up of the
   administration portal shows a form first) */
const shows = element => !!element && element.getBoundingClientRect().height > 0;

function decorate() {
  if (!OVERLAY || document.querySelector('.plicea-drag')) {
    return;
  }
  const header = document.querySelector('.titlebar');
  /* the strip moves the window while no header of the IDE shows, and gives way to it once it does */
  const strip = document.createElement('div');
  strip.className = 'plicea-drag';
  document.body.appendChild(strip);
  const place = () => {
    strip.hidden = shows(header);
    sayColours();
  };
  place();
  if (header) {
    new ResizeObserver(place).observe(header);
  }
  /* a change of theme changes the header's colours: the theme is data-theme of the page's root (prefs.ts,
     applyPrefs), or the system's where it names none */
  new MutationObserver(sayColours).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', sayColours);
}

if (OVERLAY) {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', decorate);
  } else {
    decorate();
  }
}
