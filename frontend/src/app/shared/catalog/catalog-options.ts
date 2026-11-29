import { CareService, ProductSummary } from '../../core/services/inventory.models';
import { formatQty, unitLabel } from '../utils/stock';

/** Opción de un buscador de cargos: un servicio del catálogo o un producto en una de sus presentaciones. */
export interface CatalogOption {
  key: string;
  kind: 'SERVICE' | 'PRODUCT';
  careServiceId?: number;
  productId?: number;
  presentationId?: number;
  description: string;
  detail: string;
  unitPrice: number;
  /** Lleva un producto controlado: pide N.º de receta */
  controlled: boolean;
  /** Código de barras de la presentación (lector en venta de mostrador) */
  barcode?: string | null;
  /** Productos: stock en unidad base y cuántas trae la presentación (aviso de stock al vender) */
  stockBase?: number;
  factor?: number;
}

/** Servicios activos cuyo nombre contiene el texto (sin tildes ni mayúsculas). */
export function toServiceOptions(catalog: CareService[], term: string, max = 5): CatalogOption[] {
  const q = normalizeText(term);
  if (q.length < 2) return [];
  return rankByTerm(
    catalog.filter((s) => s.active && normalizeText(s.name).includes(q)),
    term,
    (s) => s.name,
  )
    .slice(0, max)
    .map((s) => ({
      key: `s${s.id}`,
      kind: 'SERVICE',
      careServiceId: s.id,
      description: s.name,
      detail: s.supplies.length ? `usa ${s.supplies.map((x) => x.name).join(', ')}` : '',
      unitPrice: s.price,
      controlled: s.supplies.some((x) => x.controlled),
    }));
}

/** Cada presentación con precio es una opción: "Pipeta antipulgas · Unidad". */
export function toProductOptions(products: ProductSummary[]): CatalogOption[] {
  return products.flatMap((p) =>
    p.chargeable === false
      ? []
      : p.presentations
          .filter((pr) => pr.active && pr.price !== null)
          .map((pr) => ({
            key: `p${pr.id}`,
            kind: 'PRODUCT' as const,
            productId: p.id,
            presentationId: pr.id,
            description: `${p.name} · ${pr.name}`,
            detail: `stock ${formatQty(p.totalStock)} ${unitLabel(p.baseUnit, p.totalStock)}`,
            unitPrice: pr.price as number,
            controlled: p.controlled,
            barcode: pr.barcode,
            stockBase: p.totalStock,
            factor: pr.factor,
          })),
  );
}

/**
 * Ordena por parecido: primero lo que empieza con lo escrito ("eco" → Ecografía), luego lo que tiene
 * una palabra que empieza así y al final lo que solo lo contiene ("reconsulta"). Estable.
 */
export function rankByTerm<T>(items: T[], term: string, text: (item: T) => string): T[] {
  const q = normalizeText(term);
  if (!q) return items;
  const score = (item: T) => {
    const t = normalizeText(text(item));
    if (t.startsWith(q)) return 0;
    if (t.split(/[^a-z0-9ñ]+/).some((w) => w.startsWith(q))) return 1;
    return 2;
  };
  return items
    .map((item, i) => ({ item, i, s: score(item) }))
    .sort((a, b) => a.s - b.s || a.i - b.i)
    .map((x) => x.item);
}

export function normalizeText(value: string): string {
  return value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}
