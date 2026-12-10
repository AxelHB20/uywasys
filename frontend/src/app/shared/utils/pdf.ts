/** Medidas de una hoja A4 en milímetros y el margen que se deja alrededor */
const A4 = { width: 210, height: 297, margin: 10 };
/** Alto (mm) de la línea de arriba («continuación») y del pie («Hoja 1 de 2») */
const BAND_MM = 6;

export interface PdfOptions {
  /** Al pie de cada hoja, a la derecha: «PR-00003» → «PR-00003 · Hoja 1 de 2» */
  footer?: string;
  /** Arriba, desde la hoja 2: «PR-00003 · Cirugía · Chispa · continuación» */
  continuation?: string;
}

/** Un tramo que no se parte entre hojas (una fila, el bloque del total y las firmas) */
export interface PdfAtom {
  top: number;
  bottom: number;
}

/** Títulos de la tabla: se repiten arriba si una hoja empieza en medio de la tabla */
export interface PdfHead {
  top: number;
  bottom: number;
  tableBottom: number;
}

export interface PdfPage {
  start: number;
  end: number;
  repeatHead: boolean;
}

/**
 * Dónde cortar cada hoja (en px del elemento): siempre entre filas o bloques, nunca a la mitad
 * de uno. Si nada permite cortar (un bloque más alto que la hoja), corta donde llega la hoja.
 */
export function planPages(
  total: number,
  firstCapacity: number,
  nextCapacity: number,
  atoms: PdfAtom[],
  head: PdfHead | null,
): PdfPage[] {
  const pages: PdfPage[] = [];
  const inside = (p: number) => atoms.some((a) => a.top < p - 0.5 && p + 0.5 < a.bottom);
  // Lo que queda después del último bloque es solo el margen de la hoja: no merece otra hoja
  const contentEnd = atoms.length ? Math.max(...atoms.map((a) => a.bottom)) : total;
  let start = 0;
  while (start < total - 0.5 && pages.length < 200) {
    const first = pages.length === 0;
    const repeatHead =
      !first && !!head && start >= head.bottom - 0.5 && start < head.tableBottom - 0.5;
    const capacity =
      (first ? firstCapacity : nextCapacity) - (repeatHead && head ? head.bottom - head.top : 0);
    const limit = start + capacity;
    if (limit >= total - 0.5 || limit >= contentEnd - 0.5) {
      pages.push({ start, end: Math.min(total, limit), repeatHead });
      break;
    }
    let cut = 0;
    for (const atom of atoms)
      for (const p of [atom.top, atom.bottom]) {
        // No deja una hoja casi vacía ni los títulos de la tabla solos al pie
        if (p <= start + capacity * 0.3 || p > limit || p <= cut || inside(p)) continue;
        if (head && Math.abs(p - head.bottom) < 1) continue;
        cut = p;
      }
    if (!cut) cut = limit;
    pages.push({ start, end: cut, repeatHead });
    start = cut;
  }
  return pages;
}

/** Filas y bloques marcados con data-pdf-keep, y los títulos de la primera tabla */
function measure(element: HTMLElement): { atoms: PdfAtom[]; head: PdfHead | null; scale: number } {
  const box = element.getBoundingClientRect();
  const scale = box.height ? element.offsetHeight / box.height : 1;
  const rel = (r: DOMRect) => ({
    top: (r.top - box.top) * scale,
    bottom: (r.bottom - box.top) * scale,
  });
  const atoms = [...element.querySelectorAll<HTMLElement>('tbody tr, [data-pdf-keep]')]
    .map((el) => rel(el.getBoundingClientRect()))
    .filter((a) => a.bottom > a.top);
  const thead = element.querySelector('thead');
  const table = thead?.closest('table');
  const head =
    thead && table
      ? {
          ...rel(thead.getBoundingClientRect()),
          tableBottom: rel(table.getBoundingClientRect()).bottom,
        }
      : null;
  return { atoms, head, scale };
}

/**
 * Descarga un elemento de la página como PDF A4 (por ejemplo, la hoja de un comprobante).
 * El navegador lo dibuja tal como se ve —mismo diseño, QR y sellos— y lo pone en el PDF;
 * no pasa por el servidor. Si es más alto que una hoja, sigue en las siguientes, cortando
 * entre filas (nunca a la mitad de una) y repitiendo los títulos de la tabla.
 * Las librerías se cargan recién al usarla.
 */
export async function downloadPdf(
  element: HTMLElement,
  fileName: string,
  options: PdfOptions = {},
): Promise<void> {
  const [{ toJpeg }, { jsPDF }] = await Promise.all([import('html-to-image'), import('jspdf')]);
  const { atoms, head } = measure(element);
  const image = await toJpeg(element, {
    quality: 0.92,
    pixelRatio: 2.5,
    backgroundColor: '#ffffff',
    // Tamaño exacto de la hoja: sin esto se cuelan sus márgenes de centrado y la corren
    width: element.offsetWidth,
    height: element.offsetHeight,
    style: { margin: '0', transform: 'none', boxShadow: 'none' },
    // Lo marcado como no imprimible tampoco va al PDF
    filter: (node) => !(node instanceof HTMLElement && node.classList.contains('no-print')),
  });

  const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true });
  const width = A4.width - A4.margin * 2;
  const mmPerPx = width / element.offsetWidth;
  const height = element.offsetHeight * mmPerPx;
  const footerMm = options.footer ? BAND_MM : 0;
  const topMm = (n: number) => A4.margin + (n > 0 && options.continuation ? BAND_MM : 0);
  const usable = (n: number) => A4.height - A4.margin - footerMm - topMm(n);
  const pages = planPages(
    element.offsetHeight,
    usable(0) / mmPerPx,
    usable(1) / mmPerPx,
    atoms,
    head,
  );

  // Dibuja solo el tramo [desde, hasta) de la imagen en la posición y de la hoja
  const slice = (y: number, from: number, to: number) => {
    pdf.saveGraphicsState();
    pdf.rect(A4.margin, y, width, (to - from) * mmPerPx, null);
    pdf.clip();
    pdf.discardPath();
    pdf.addImage(image, 'JPEG', A4.margin, y - from * mmPerPx, width, height, 'hoja');
    pdf.restoreGraphicsState();
  };

  pages.forEach((page, n) => {
    if (n > 0) pdf.addPage();
    let y = topMm(n);
    if (page.repeatHead && head) {
      slice(y, head.top, head.bottom);
      y += (head.bottom - head.top) * mmPerPx;
    }
    slice(y, page.start, page.end);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8);
    pdf.setTextColor(71, 85, 105);
    pdf.setDrawColor(203, 213, 225);
    pdf.setLineWidth(0.2);
    if (n > 0 && options.continuation) {
      pdf.text(options.continuation, A4.margin, A4.margin + 3.5, { maxWidth: width });
      pdf.line(A4.margin, A4.margin + BAND_MM - 1, A4.width - A4.margin, A4.margin + BAND_MM - 1);
    }
    if (options.footer) {
      const base = A4.height - A4.margin;
      pdf.line(A4.margin, base - BAND_MM + 1, A4.width - A4.margin, base - BAND_MM + 1);
      if (n < pages.length - 1) pdf.text(`Continúa en la hoja ${n + 2}`, A4.margin, base - 1.5);
      pdf.text(
        `${options.footer} · Hoja ${n + 1} de ${pages.length}`,
        A4.width - A4.margin,
        base - 1.5,
        {
          align: 'right',
        },
      );
    }
  });
  pdf.save(fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`);
}
