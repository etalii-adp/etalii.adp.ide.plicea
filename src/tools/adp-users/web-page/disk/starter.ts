/* What a new web page starts with: no section, no component, and the style sheet the components of the examples are
   drawn with, so that its page.css is never empty. The six pages of the examples have this style sheet as their
   page.css.

   Every colour is one of the custom properties the page tool gives its sheet, with the value of the light theme to fall
   back on: a browser that opens page.html shows the page in those values, and the page tool shows it in the theme of
   the IDE. */
import type { PageDocument } from '../document';

export const STYLE_SHEET = `/* How this page looks. A colour is a custom property of the tool that shows the page, or else the value after it. */
* {
  box-sizing: border-box;
}
h2 {
  margin: 0 0 4px;
  font-size: 22px;
  letter-spacing: -0.01em;
}
p {
  margin: 0;
  color: var(--page-mut, #667085);
}
.b-nav {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
  border-bottom: 1px solid var(--page-line, #e4e7ec) !important;
}
.b-nav b {
  color: var(--page-brand, #0f6e5b);
  margin-right: auto;
}
.b-nav span {
  color: var(--page-mut, #667085);
}
.fake {
  display: inline-flex;
  align-items: center;
  height: 28px;
  padding: 0 12px;
  border-radius: 5px;
  background: var(--page-brand, #0f6e5b);
  color: #fff;
  font-weight: 500;
}
.fin {
  display: block;
  height: 30px;
  border: 1px solid var(--page-line, #e4e7ec);
  border-radius: 5px;
  padding: 0 9px;
  line-height: 28px;
  color: var(--page-mut, #667085);
  background: var(--page, #fff);
}
.b-hero {
  margin: -14px -20px;
  background: var(--page-soft, #f2f5f9);
  padding: 28px 20px;
}
.b-hero .rowf {
  display: flex;
  gap: 8px;
  margin-top: 12px;
  flex-wrap: wrap;
}
.b-hero .fin {
  width: 160px;
}
.b-cards {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
  gap: 12px;
}
.b-cards div {
  border: 1px solid var(--page-line, #e4e7ec);
  border-radius: 6px;
  padding: 12px;
}
.b-cards b {
  display: block;
  margin-bottom: 3px;
}
.b-map svg {
  display: block;
  width: 100%;
  height: auto;
  border-radius: 6px;
  background: var(--page-soft, #f2f5f9);
}
.b-form {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 10px;
  max-width: 520px;
}
.b-form label {
  font-size: 12px;
  color: var(--page-mut, #667085);
  display: grid;
  gap: 3px;
}
.b-send {
  margin-top: 12px;
}
.ptable {
  width: 100%;
  border-collapse: collapse;
  font-size: 12.5px;
}
.ptable th {
  text-align: left;
  color: var(--page-mut, #667085);
  font-weight: 500;
}
.ptable th,
.ptable td {
  padding: 6px 8px;
  border-bottom: 1px solid var(--page-line, #e4e7ec);
}
.pbars {
  display: flex;
  align-items: flex-end;
  gap: 10px;
  height: 110px;
  margin-bottom: 20px;
  padding-top: 6px;
}
.pbars div {
  flex: 1;
  background: var(--page-brand, #0f6e5b);
  border-radius: 3px 3px 0 0;
  opacity: 0.85;
  position: relative;
}
.pbars span {
  position: absolute;
  bottom: -18px;
  left: 0;
  right: 0;
  text-align: center;
  font-size: 11px;
  color: var(--page-mut, #667085);
}
.warnb {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  margin-top: 8px;
  font-size: 12px;
  color: #8a5a00;
  background: #fff4d6;
  border-radius: 4px;
  padding: 2px 8px;
}
`;

export const newExampleFile = (): PageDocument => ({ sections: [], components: [], from: '', css: STYLE_SHEET });

/* what a new one starts with where the agent adds it: no section and no component either way */
export const newEmptyFile = newExampleFile;
