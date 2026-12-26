/* What a website bookmark draws: the website its file names, filling the document area, with Reload and Open in
   Browser as symbol buttons beside the breadcrumbs (Side). A bookmark that names none says where its address is
   entered; one whose address cannot be shown says why it is not shown, and the Problems say what is wrong
   (service/checks/checks.ts). A website that refuses to be framed by another page, as many do with X-Frame-Options or
   frame-ancestors, cannot be told apart from an empty one by the page that frames it, so in a browser the row says,
   beside the buttons, that such a website cannot be shown and Open in Browser shows it. The desktop app shows such a
   website all the same (src/desktop/framing.mjs), and says so (pliceaApp.framesAnyWebsite), so there the row says
   nothing of it. The frame is sandboxed: the website runs its own scripts at its own origin, and may open windows,
   which open in the person's browser, but never leads Plicea's page away. */
import type { VNode } from 'preact';
import { Side } from '../../../../../core/client/common/tool/kit';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import { openInBrowser } from './links';
import { viewWith, framesAnyWebsite, REFUSED, SANDBOX, useBookmarkView } from './view';

/* the symbol buttons beside the breadcrumbs, and what is said before them */
const Buttons = ({ url, reload, hint }: { url: string; reload?: () => void; hint: string }): VNode => (
  <Side>
    {hint ? (
      <span class="bm-hint" title={hint}>
        {hint}
      </span>
    ) : null}
    {reload ? (
      <button class="ib" data-reload="" title="Reload" aria-label="Reload" onClick={reload}>
        {ico('reload')}
      </button>
    ) : null}
    <button
      class="ib"
      data-open=""
      title={`Open in Browser: ${url}`}
      aria-label="Open in Browser"
      onClick={() => {
        openInBrowser(url);
      }}
    >
      {ico('external')}
    </button>
  </Side>
);

export const BookmarkView = (props: { text: string }): VNode => {
  const { loads, setLoads, url, use } = useBookmarkView(props);

  if (!url) {
    return (
      <div class="bm bm-empty" data-empty="">
        <p class="bm-note">Enter the URL of the website in the Properties.</p>
      </div>
    );
  }
  if (!use) {
    return (
      <div class="bm bm-empty" data-wrong="">
        <p class="bm-note">This URL cannot be shown. The Problems say why.</p>
      </div>
    );
  }
  if (use === 'browser') {
    return (
      <div class="bm" data-browser="">
        <Buttons url={url} hint="" />
        <div class="bm-empty">
          <p class="bm-note">This website is not https, so Plicea does not show it. Open in Browser opens it.</p>
        </div>
      </div>
    );
  }
  return (
    <div class="bm" data-shown="">
      <Buttons
        url={url}
        reload={() => {
          setLoads(loads + 1);
        }}
        hint={framesAnyWebsite() ? '' : REFUSED}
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
export const Thumb = (): VNode => (
  <>
    <rect x="62" y="5" width="68" height="34" rx="3" />
    <path d="M62 13h68M67 9h2M72 9h2M70 22h36M70 28h48M70 34h28M118 5v14l4-3 4 3V5" />
  </>
);

/* the tool, drawn with this template */
export const view = viewWith({ BookmarkView });

/* the small picture on the card of an item of it on a canvas */
export { Thumb as thumb };
