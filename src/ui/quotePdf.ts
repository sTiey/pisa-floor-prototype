/**
 * The quote saved as a real PDF file, the same on every device (Tai 2026-12-10: "ทำให้หน้านี้บันทึกได้จริง"):
 * the page drawn as a picture at its own width (860 CSS px, twice over for sharpness), however small the
 * screen shows it, cut into A4 pages between its blocks (never through a row of the price list or a tile's
 * card), and handed to the phone's share sheet or downloaded. Not the browser's print: the in-app browsers
 * people open links in (LINE, Facebook) have none, and each browser prints the page its own way.
 * The libraries load only when asked (they are big).
 */

/** A4, portrait: height over width. */
const A4 = 297 / 210;
/** White kept at the top and foot of every page but the first's top (the band runs to its edge), CSS px. */
export const PAGE_MARGIN = 36;

/**
 * Where the pages start and end (CSS px down the page): each page ends at the last place it may be cut
 * (`cuts`: the tops of blocks) that fits, if that fills at least half of it; otherwise where it is full.
 */
export function pageSlices(cuts: number[], total: number, pageH: number, margin = PAGE_MARGIN): [number, number][] {
  const at = [...new Set(cuts.map((c) => Math.round(c)))].filter((c) => c > 0 && c < total).sort((a, b) => a - b);
  const out: [number, number][] = [];
  let start = 0;
  while (start < total - 1) {
    const room = pageH - (out.length ? 2 * margin : margin);
    if (total - start <= room) {
      out.push([start, total]);
      break;
    }
    const fit = at.filter((c) => c > start + room / 2 && c <= start + room);
    const end = fit.length ? fit[fit.length - 1] : start + room;
    out.push([start, end]);
    start = end;
  }
  return out;
}

/** The blocks a page may break before: every block of the page, a tile's card, a row of a list. */
const CUT_AT = ':scope > *, .quote-tile, .quote-rail, .quote-look-rest, .quote-planwrap, .quote-lines-group, .quote-lines h3, .quote-lines p, .quote-roomlist li, .quote-total, .quote-notes';

export async function quotePdf(sheet: HTMLElement, width: number): Promise<Blob> {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import('html2canvas-pro'), import('jspdf')]);
  // the page as it is laid out (its width), whatever it is scaled to on screen
  const box = sheet.getBoundingClientRect();
  const k = box.width / width;
  // a little above each block's top: cut right on it, the page's foot caught a sliver of its first rule
  const cuts = [...sheet.querySelectorAll<HTMLElement>(CUT_AT)].map((e) => (e.getBoundingClientRect().top - box.top) / k - 3);
  const total = sheet.offsetHeight;
  const scale = 2;
  const pic = await html2canvas(sheet, {
    scale,
    backgroundColor: '#ffffff',
    width,
    windowWidth: width,
    logging: false,
    onclone: (doc, el) => {
      // the drawing library lays text with letter spacing out glyph by glyph, measured without the page's
      // even-width digits: "฿50,413" came out "฿50,41 3"; in the file, plain spacing and digits
      const fix = doc.createElement('style');
      fix.textContent = '.quote-sheet, .quote-sheet * { letter-spacing: normal !important; font-variant-numeric: normal !important; }';
      doc.head.appendChild(fix);
      // drawn at full size: no scaling, no frame round it
      el.style.transform = 'none';
      el.style.setProperty('--rule', '1px');
      const frame = el.parentElement;
      if (frame) frame.style.cssText = 'width:auto;height:auto;overflow:visible;box-shadow:none';
    },
  });
  const pageH = width * A4;
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true });
  const mm = 210 / width;
  pageSlices(cuts, total, pageH).forEach(([a, b], i) => {
    const c = document.createElement('canvas');
    c.width = pic.width;
    c.height = Math.max(1, Math.round((b - a) * scale));
    const g = c.getContext('2d')!;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(pic, 0, Math.round(a * scale), pic.width, c.height, 0, 0, c.width, c.height);
    if (i) pdf.addPage('a4', 'portrait');
    pdf.addImage(c.toDataURL('image/jpeg', 0.9), 'JPEG', 0, i ? PAGE_MARGIN * mm : 0, 210, (b - a) * mm, undefined, 'FAST');
  });
  return pdf.output('blob');
}

/**
 * The file to the person: a phone's share sheet (Save to Files, LINE, mail), else a download, else the
 * PDF opened in a tab of its own (an in-app browser that downloads nothing still shows it, to save from).
 */
export async function hand(blob: Blob, name: string): Promise<void> {
  const file = new File([blob], name, { type: 'application/pdf' });
  const touch = matchMedia('(pointer: coarse)').matches;
  if (touch && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (e) {
      if ((e as DOMException).name === 'AbortError') return; // closed the share sheet: nothing more
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  if ('download' in a) {
    document.body.appendChild(a);
    a.click();
    a.remove();
  } else window.open(url, '_blank');
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
