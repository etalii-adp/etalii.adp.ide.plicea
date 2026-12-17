/* What a website bookmark draws: the website its file names, framed below a bar with its address, Reload and Open in
   Browser. A bookmark that names none says where its address is entered; one whose address cannot be shown says why
   it is not shown, and the Problems say what is wrong (service/checks/checks.ts). A website that refuses to be framed
   by another page, as many do with X-Frame-Options or frame-ancestors, cannot be told apart from an empty one by the
   page that frames it, so in a browser the bar says that Open in Browser shows such a website. The desktop app shows
   such a website all the same (src/desktop/framing.cjs), and says so (pliceaApp.framesAnyWebsite), so there the bar
   says nothing of it. The frame is sandboxed: the website
   runs its own scripts at its own origin, and may open windows, which open in the person's browser, but never leads
   Plicea's page away. */
import type { VNode } from 'preact';
import { useState } from 'preact/hooks';
import { ico } from '../../../ide/ide-symbols/client/public';
import { urlOf, useOf } from '../document';
import { openInBrowser } from './links';

/* whether the page runs in the desktop app, which shows websites that refuse to be framed elsewhere */
const framesAnyWebsite = (): boolean =>
  (globalThis as { pliceaApp?: { framesAnyWebsite?: boolean } }).pliceaApp?.framesAnyWebsite === true;

const SANDBOX = 'allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox';

const Bar = ({ url, reload, hint }: { url: string; reload?: () => void; hint: string }): VNode => (
  <div class="bm-bar">
    <span class="bm-icon">{ico('globe')}</span>
    <span class="bm-url" title={url}>
      {url}
    </span>
    <span class="bm-hint">{hint}</span>
    {reload ? (
      <button class="btn" title="Load the website again" onClick={reload}>
        Reload
      </button>
    ) : null}
    <button class="btn primary" title="Open the website in your browser" onClick={() => openInBrowser(url)}>
      Open in Browser
    </button>
  </div>
);

export const BookmarkView = ({ text }: { text: string }): VNode => {
  const [loads, setLoads] = useState(0);
  const url = urlOf(text);
  const use = useOf(url);
  if (!url)
    return (
      <div class="bm bm-empty" data-empty="">
        <p class="bm-note">Enter the URL of the website in the Properties.</p>
      </div>
    );
  if (!use)
    return (
      <div class="bm bm-empty" data-wrong="">
        <p class="bm-note">This URL cannot be shown. The Problems say why.</p>
      </div>
    );
  if (use === 'browser')
    return (
      <div class="bm" data-browser="">
        <Bar url={url} hint="Plicea shows https websites alone" />
        <div class="bm-empty">
          <p class="bm-note">This website is not https, so Plicea does not show it. Open in Browser opens it.</p>
        </div>
      </div>
    );
  return (
    <div class="bm" data-shown="">
      <Bar
        url={url}
        reload={() => setLoads(loads + 1)}
        hint={framesAnyWebsite() ? '' : 'Stays empty? The website refuses to be shown here'}
      />
      <iframe
        key={`${url}#${loads}`}
        class="bm-frame"
        src={url}
        title={url}
        sandbox={SANDBOX}
        referrerpolicy="no-referrer"
        allow="fullscreen; clipboard-write"
      />
    </div>
  );
};

/* the small picture of a website bookmark on the card of an item on a canvas: a browser window with a bookmark */
export const Thumb = () => (
  <>
    <rect x="62" y="5" width="68" height="34" rx="3" />
    <path d="M62 13h68M67 9h2M72 9h2M70 22h36M70 28h48M70 34h28M118 5v14l4-3 4 3V5" />
  </>
);
