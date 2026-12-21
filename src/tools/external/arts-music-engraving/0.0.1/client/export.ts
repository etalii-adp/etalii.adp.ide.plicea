/* The pages of a score as files (etalii.adp spec 120, FR-058): the page in sight as an SVG file, and every page of the
   shown book as one PDF, both at the size of the paper the score asks for. Every sign of Bravura is an outline in them
   (library-vexflow's outline), so they show as the page does wherever they are opened. What goes wrong is said in
   Problems. */
import type { Item, ToolHost } from '../../../../../core/client/common/tool/kit';
import { pdfOf } from '../../../../libraries/library-pdf/0.0.1/client/public';
import { outline, UNIT, type Engraving } from '../../../../libraries/library-vexflow/0.0.1/client/public';
import type { Engraved, EngravedPage } from './engrave/engrave';

const SVG = 'http://www.w3.org/2000/svg';

/* a page as one SVG drawing, its signs outlined, measured in millimetres */
export async function pageDrawing(page: EngravedPage, engraved: Engraved, engraver: Engraving): Promise<SVGSVGElement> {
  const { sheet } = engraved;
  const drawing = document.createElementNS(SVG, 'svg');
  drawing.setAttribute('xmlns', SVG);
  drawing.setAttribute('width', `${(sheet.width / sheet.perMillimetre).toFixed(2)}mm`);
  drawing.setAttribute('height', `${(sheet.height / sheet.perMillimetre).toFixed(2)}mm`);
  drawing.setAttribute('viewBox', `0 0 ${sheet.width * UNIT} ${sheet.height * UNIT}`);
  const paper = document.createElementNS(SVG, 'rect');
  paper.setAttribute('width', String(sheet.width * UNIT));
  paper.setAttribute('height', String(sheet.height * UNIT));
  paper.setAttribute('fill', '#ffffff');
  drawing.append(paper);
  const words = (text: string, x: number, y: number, size: number, anchor: string, italic = false): void => {
    const line = document.createElementNS(SVG, 'text');
    line.textContent = text;
    line.setAttribute('x', String(x * UNIT));
    line.setAttribute('y', String(y * UNIT));
    line.setAttribute('font-size', String(size * UNIT));
    line.setAttribute('font-family', 'Times');
    line.setAttribute('text-anchor', anchor);
    line.setAttribute('fill', '#000000');
    if (italic) {
      line.setAttribute('font-style', 'italic');
    }
    drawing.append(line);
  };
  for (const title of page.titles) {
    words(
      title.text,
      title.x,
      title.y,
      title.size,
      title.align === 'center' ? 'middle' : title.align === 'right' ? 'end' : 'start',
      title.italic,
    );
  }
  /* VexFlow draws a system into an svg element of its own, whose signs move into a group at the system's place */
  const place = document.createElement('div');
  for (const system of page.systems) {
    place.replaceChildren();
    const drawn = engraver.draw(place, system.sign);
    const group = document.createElementNS(SVG, 'g');
    for (const attribute of Array.from(drawn.element.attributes)) {
      if (!['width', 'height', 'viewBox', 'style', 'xmlns', 'pointer-events'].includes(attribute.name)) {
        group.setAttribute(attribute.name, attribute.value);
      }
    }
    group.setAttribute('transform', `translate(${system.x * UNIT} ${(system.y - drawn.top) * UNIT})`);
    group.append(...Array.from(drawn.element.childNodes));
    drawing.append(group);
  }
  if (page.number > 1) {
    words(String(page.number), sheet.width - sheet.right, sheet.top / 2 + 1.6, 2, 'end');
  }
  await outline(drawing);
  return drawing;
}

/* a name of a file from the name of the score and what it holds, without what a file system refuses */
const fileName = (item: Item, what: string, extension: string): string =>
  `${(item.name.replace(/\.(ly|ily)$/i, '') + (what ? ` - ${what}` : '')).replace(/[\\/:*?"<>|]+/g, ' ').trim()}.${extension}`;

/* hands a file to the browser to save, as Save As does */
function download(content: Blob, name: string): void {
  const address = URL.createObjectURL(content);
  const link = document.createElement('a');
  link.href = address;
  link.download = name;
  link.style.display = 'none';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => {
    URL.revokeObjectURL(address);
  }, 60_000);
}

/* the page in sight as an SVG file */
export async function exportSvg(
  host: ToolHost,
  item: Item,
  engraved: Engraved,
  engraver: Engraving,
  pageIndex: number,
  book: string,
): Promise<void> {
  const page = engraved.pages[pageIndex];
  if (!page) {
    return;
  }
  try {
    const drawing = await pageDrawing(page, engraved, engraver);
    const text = '<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(drawing);
    download(new Blob([text], { type: 'image/svg+xml' }), fileName(item, `${book} page ${page.number}`, 'svg'));
  } catch (error) {
    host.problems.failed(item, `Page ${page.number} could not be exported as SVG: ${String(error)}`);
  }
}

/* every page of the shown book as one PDF */
export async function exportPdf(
  host: ToolHost,
  item: Item,
  engraved: Engraved,
  engraver: Engraving,
  book: string,
): Promise<void> {
  try {
    const { sheet } = engraved;
    const width = sheet.width / sheet.perMillimetre;
    const height = sheet.height / sheet.perMillimetre;
    const pages = [];
    for (const page of engraved.pages) {
      pages.push({ drawing: await pageDrawing(page, engraved, engraver), width, height });
    }
    download(await pdfOf(pages, book || item.name), fileName(item, book, 'pdf'));
  } catch (error) {
    host.problems.failed(item, `The score could not be exported as PDF: ${String(error)}`);
  }
}
