import { planPages } from './pdf';

/** Filas de 30 px desde y = 200 (títulos de la tabla de 170 a 200) */
const rows = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ top: 200 + i * 30, bottom: 230 + i * 30 }));

describe('planPages (PDF en varias hojas)', () => {
  it('si entra en una hoja, una sola hoja', () => {
    expect(planPages(800, 1000, 1000, rows(10), null)).toEqual([
      { start: 0, end: 800, repeatHead: false },
    ]);
  });

  it('corta entre filas, nunca a la mitad de una, y repite los títulos de la tabla', () => {
    const atoms = rows(30); // filas hasta y = 1100
    const head = { top: 170, bottom: 200, tableBottom: 1100 };
    const pages = planPages(1400, 1000, 1000, [...atoms, { top: 1120, bottom: 1400 }], head);
    expect(pages[0].end).toBe(980); // borde de fila (200 + 26 × 30), no 1000
    for (const p of pages.slice(1)) {
      expect(atoms.some((a) => a.top === p.start || a.bottom === p.start) || p.start === 1120).toBe(
        true,
      );
    }
    expect(pages[1].repeatHead).toBe(true);
    expect(pages.at(-1)!.end).toBe(1400);
  });

  it('el bloque del total y las firmas no se parte: pasa entero a la hoja siguiente', () => {
    const atoms = [...rows(20), { top: 820, bottom: 1150 }];
    const pages = planPages(1150, 1000, 1000, atoms, null);
    expect(pages[0].end).toBe(820); // justo antes del bloque
    expect(pages[1]).toMatchObject({ start: 820, end: 1150 });
  });

  it('no deja los títulos de la tabla solos al pie de una hoja', () => {
    const atoms = [{ top: 0, bottom: 160 }, ...rows(30)];
    const head = { top: 170, bottom: 200, tableBottom: 1100 };
    const pages = planPages(1100, 210, 1000, atoms, head);
    expect(pages[0].end).not.toBe(200);
  });

  it('si un bloque es más alto que la hoja, corta donde llega la hoja (no se queda sin avanzar)', () => {
    const pages = planPages(2500, 1000, 1000, [{ top: 0, bottom: 2500 }], null);
    expect(pages.map((p) => p.end)).toEqual([1000, 2000, 2500]);
  });

  it('el margen de abajo de la hoja no crea una hoja vacía', () => {
    const pages = planPages(1040, 1000, 1000, [{ top: 100, bottom: 990 }], null);
    expect(pages).toEqual([{ start: 0, end: 1000, repeatHead: false }]);
  });
});
