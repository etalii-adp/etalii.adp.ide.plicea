/* What lets a website bookmark (src/tools/adp-users/content-bookmark-website) show a website that refuses to be framed,
   in the desktop app alone. Many websites send X-Frame-Options or a Content-Security-Policy with frame-ancestors, and a
   browser then leaves a frame of them empty. In the app's window the page that frames them is always Plicea's own, so
   the app takes those two rules out of the answer to a frame's first load, and of nothing else:

   - only a frame of the app's own window, whose parent is a page of the program itself (127.0.0.1 or localhost), so a
     frame a website makes inside itself keeps the rules it is sent;
   - only https, as the bookmark frames https alone;
   - only those rules: every other header, and every other directive of the policy, stays as the website sent it.

   The frame stays sandboxed by the bookmark (no top navigation) and runs at the website's own origin, so it reaches
   nothing of Plicea's page, and Plicea's own pages keep their headers (src/service/http.ts). */

/* a page of the program itself, whichever of its two portals */
function isOwn(url) {
  try {
    const { hostname, protocol } = new URL(url);
    return protocol === 'http:' && (hostname === '127.0.0.1' || hostname === 'localhost');
  } catch {
    return false;
  }
}

/** A policy without its frame-ancestors directive; '' where nothing else is left of it. */
function withoutFrameAncestors(policy) {
  return policy
    .split(';')
    .map(directive => directive.trim())
    .filter(directive => directive && !/^frame-ancestors(\s|$)/i.test(directive))
    .join('; ');
}

/** The headers of an answer without X-Frame-Options and without frame-ancestors in its Content-Security-Policy, or
    undefined where it has neither, so that it is passed on untouched. */
function unframed(headers) {
  let changed = false;
  const kept = {};
  for (const [name, values] of Object.entries(headers ?? {})) {
    const lower = name.toLowerCase();
    if (lower === 'x-frame-options') {
      changed = true;
      continue;
    }
    if (lower === 'content-security-policy') {
      const list = (Array.isArray(values) ? values : [values]).map(String);
      const left = list.map(withoutFrameAncestors);
      if (left.some((policy, at) => policy !== list[at].trim())) {
        changed = true;
      }
      const nonEmpty = left.filter(Boolean);
      if (nonEmpty.length) {
        kept[name] = nonEmpty;
      }
      continue;
    }
    kept[name] = values;
  }
  return changed ? kept : undefined;
}

/** Whether a response is the first load of a website bookmark's frame in the window: a frame of that window, at https,
    whose parent is a page of the program. */
function isBookmarkFrame(details, window) {
  if (details.resourceType !== 'subFrame' || !window || details.webContentsId !== window.webContents.id) {
    return false;
  }
  if (!/^https:/i.test(details.url)) {
    return false;
  }
  const parent = details.frame?.parent;
  return !!parent && isOwn(parent.url);
}

/** Lets the window's website bookmarks show what refuses to be framed (see above). */
function letBookmarksFrame(session, windowOf) {
  session.webRequest.onHeadersReceived({ urls: ['https://*/*'] }, (details, done) => {
    let parentOk = false;
    try {
      parentOk = isBookmarkFrame(details, windowOf());
    } catch {
      /* a frame that is gone meanwhile has nothing to show */
    }
    const headers = parentOk ? unframed(details.responseHeaders) : undefined;
    done(headers ? { responseHeaders: headers } : {});
  });
}

module.exports = { letBookmarksFrame, unframed, withoutFrameAncestors, isBookmarkFrame, isOwn };
