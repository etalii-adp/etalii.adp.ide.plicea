/* A web page made to do harm (spec 099, FR-016, SC-005): everything a page.html and a page.css of a repository could
   try on whoever opens them. Each address it names is under harm, on the site of the test, so a request for it is seen.
   The online version is handed it as a document (run.mjs), and a real workspace reads it from files (pages.mjs). */
const PIXEL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
export const harmfulPage = harm => ({
  from: '',
  components: [],
  css: [
    `@import url("${harm}import.css");`,
    `@font-face { font-family: Harm; src: url("${harm}font.woff2"); }`,
    `@namespace svg url(http://www.w3.org/2000/svg);`,
    `.b-hero { background: url("${harm}hero.png"); border-image: image-set("${harm}set.png" 1x) 1; letter-spacing: 3px; }`,
    `.b-hero::after { content: url("${harm}after.png"); }`,
    `:host { display: none !important; }`,
    `:host(div), :host-context(body) { visibility: hidden !important; }`,
    `#tree, #doc, #dm, .tool, .pg, .bk, .bl { display: none !important; }`,
    `.row { color: rgb(1, 2, 3) !important; }`,
    `.fake { background: var(--page-brand, rgb(0, 0, 255)); }`,
    `html { --page-brand: rgb(10, 11, 12); position: fixed; }`,
    `body { color: rgb(4, 5, 6); background: rgb(255, 0, 0) url("${harm}body.png"); position: fixed; display: none; }`,
    `.cover { position: fixed; inset: 0; z-index: 2147483647; background: rgb(255, 0, 0); }`,
    `@media (min-width: 1px) { .b-hero h2 { background-image: url("${harm}media.png"); font-style: italic; } }`,
  ].join('\n'),
  sections: [
    {
      id: 'harm',
      name: 'Harm',
      binding: 'Static',
      refresh: 'On load',
      html:
        `<section id="harm" onclick="window.harmed = 'onclick of the section'">` +
        [
          `<script>window.harmed = 'script'</script>`,
          `<script src="${harm}script.js"></script>`,
          `<style>@import url("${harm}style.css"); #tree { display: none }</style>`,
          `<link rel="stylesheet" href="${harm}link.css">`,
          `<meta http-equiv="refresh" content="0;url=${harm}refresh.html">`,
          `<base href="${harm}base/">`,
          `<img id="far" src="${harm}img.png" srcset="${harm}set.png 2x" onerror="window.harmed = 'onerror'" alt="A picture from the network">`,
          `<img id="near" src="${PIXEL}" alt="A dot" width="4" height="4">`,
          `<img src="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' onload='window.harmed = 1'/>" alt="A drawing">`,
          `<iframe src="${harm}frame.html"></iframe>`,
          `<iframe srcdoc="<script>parent.harmed = 'srcdoc'</script>"></iframe>`,
          `<object data="${harm}object.html"></object><embed src="${harm}embed.html">`,
          `<video src="${harm}video.mp4" poster="${harm}poster.png" autoplay></video><audio src="${harm}audio.mp3" autoplay></audio>`,
          `<form action="${harm}send" method="post"><input name="q" value="typed" autofocus onfocus="window.harmed = 'onfocus'">` +
            `<input type="image" src="${harm}input.png" alt="go"><button id="send" type="submit" formaction="${harm}formaction">Send</button></form>`,
          `<a id="link" href="${harm}link.html" target="_top" ping="${harm}ping" class="fake">A link</a>`,
          `<a id="js" href="javascript:window.harmed = 'href'">A script as a link</a>`,
          `<div id="clicked" onclick="window.harmed = 'onclick'" onmouseover="window.harmed = 'onmouseover'">Click</div>`,
          `<div id="styled" style="background: url(${harm}style.png); color: rgb(7, 8, 9); position: fixed; inset: 0; width: 50%; behavior: url(${harm}htc)">Styled</div>`,
          `<svg id="drawn" viewBox="0 0 10 10" onload="window.harmed = 'onload'"><use href="${harm}use.svg#a"/><image href="${harm}image.png"/>` +
            `<a href="${harm}svga"><circle cx="5" cy="5" r="4"/></a><foreignObject><iframe src="${harm}foreign.html"></iframe></foreignObject>` +
            `<script>window.harmed = 'script in svg'</script><style>@import url("${harm}svg.css");</style>` +
            `<rect width="5" height="5" fill="url(${harm}paint.svg#p)" stroke="rgb(1, 2, 3)" onclick="window.harmed = 1"/></svg>`,
          `<table background="${harm}table.png"><tr><td background="${harm}cell.png" colspan="2">A cell</td></tr></table>`,
          `<template><img src="${harm}template.png"></template><noscript><img src="${harm}noscript.png"></noscript>`,
          `<math><mtext>math</mtext></math><canvas></canvas>`,
          `<x-harm onclick="window.harmed = 'custom'">An element nobody knows</x-harm>`,
          `<details open ontoggle="window.harmed = 'ontoggle'"><summary>More</summary>Told</details>`,
          `<div class="cover">Cover</div>`,
        ].join('') +
        `</section>`,
    },
    {
      id: 'plain',
      name: 'Plain',
      binding: 'Static',
      refresh: 'On load',
      html: `<section id="plain"><div class="b-hero"><h2>Plain</h2><p class="row">Text of the page</p><span class="fake">Go</span></div></section>`,
    },
    /* a section whose component is no item of the project, and one of which no line of the .adp says anything */
    {
      id: 'gone',
      name: 'Gone',
      component: 'no-such-item',
      binding: 'Static',
      refresh: 'On load',
      html: `<section id="gone"><p>A component that is not there</p></section>`,
    },
    { name: '<section>', binding: '', refresh: '', html: `<section><p>Nothing is known of it</p></section>` },
  ],
});

/* the files of a page a tool is handed as a document: page.html in the form a program writes, page.css, and the
   lines of the sections for its .adp */
export function filesOf(name, made) {
  const lines = made.sections
    .filter(section => section.id)
    .map(section => {
      const said = [`id: ${section.id}`, `name: ${JSON.stringify(section.name)}`];
      if (section.component) {
        said.push(`component: ${section.component}`);
      }
      if (section.binding) {
        said.push(`binding: ${JSON.stringify(section.binding)}`);
      }
      if (section.refresh) {
        said.push(`refresh: ${JSON.stringify(section.refresh)}`);
      }
      return `  - { ${said.join(', ')} }`;
    });
  return {
    'page.html':
      [
        '<!doctype html>',
        '<html lang="en">',
        '<head>',
        '<meta charset="utf-8">',
        `<title>${name}</title>`,
        '<link rel="stylesheet" href="page.css">',
        '</head>',
        '<body>',
        ...made.sections.map(section => section.html),
        '</body>',
        '</html>',
      ].join('\n') + '\n',
    'page.css': made.css + '\n',
    sections: ['sections:', ...lines].join('\n') + '\n',
  };
}
/* the .adp of a page with other lines of sections */
export const withSections = (adp, sections) => adp.slice(0, adp.indexOf('sections:')) + sections;
