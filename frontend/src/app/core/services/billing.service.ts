import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, shareReplay, tap } from 'rxjs';
import {
  BillingSettings,
  BillingSettingsInput,
  BillingStatus,
  BuyerInput,
  BuyerProposal,
  DocumentFilters,
  LookupResult,
  PrintDocument,
  DocumentPage,
  DocumentSummary,
} from './billing.models';

interface Cached<T> {
  at: number;
  req: Observable<T>;
}
/** Por si quedó algo de un cobro anterior (se limpia al cerrar el cobro) */
const BUYER_TTL_MS = 2 * 60_000;
const LOOKUP_TTL_MS = 30 * 60_000;

/** Facturación electrónica: configuración del PSE y comprobantes emitidos. */
@Injectable({ providedIn: 'root' })
export class BillingService {
  private readonly http = inject(HttpClient);
  private readonly buyers = new Map<number, Cached<BuyerProposal | null>>();
  private readonly lookups = new Map<string, Cached<LookupResult | null>>();

  status(): Observable<BillingStatus> {
    return this.http.get<BillingStatus>('/api/billing/status');
  }

  settings(): Observable<BillingSettings> {
    return this.http.get<BillingSettings>('/api/billing/settings');
  }

  save(input: BillingSettingsInput): Observable<BillingSettings> {
    return this.http.put<BillingSettings>('/api/billing/settings', input);
  }

  /** Token nuevo del PSE: se prueba antes de guardar; si falla, queda el anterior */
  updateToken(apiToken: string): Observable<BillingSettings> {
    return this.http.put<BillingSettings>('/api/billing/settings/token', { apiToken });
  }

  /** Reenvía todos los que no se pudieron enviar */
  retryAll(): Observable<{ count: number }> {
    return this.http.post<{ count: number }>('/api/billing/documents/retry-all', {});
  }

  test(): Observable<{ ok: true; message: string }> {
    return this.http.post<{ ok: true; message: string }>('/api/billing/settings/test', {});
  }

  documents(filters: DocumentFilters): Observable<DocumentPage> {
    let params = new HttpParams();
    if (filters.status) params = params.set('status', filters.status);
    if (filters.type) params = params.set('type', filters.type);
    if (filters.q?.trim()) params = params.set('q', filters.q.trim());
    if (filters.from) params = params.set('from', filters.from);
    if (filters.to) params = params.set('to', filters.to);
    if (filters.page && filters.page > 1) params = params.set('page', filters.page);
    return this.http.get<DocumentPage>('/api/billing/documents', { params });
  }

  retry(id: number): Observable<DocumentSummary> {
    return this.http.post<DocumentSummary>(`/api/billing/documents/${id}/retry`, {});
  }

  /**
   * Datos de facturación que se proponen para el cliente; null si no tiene. Se piden una vez por
   * cobro: el cobro los trae al abrirse (fresh) y alternar boleta ↔ factura reusa la respuesta.
   */
  buyer(clientId: number, fresh = false): Observable<BuyerProposal | null> {
    const hit = this.buyers.get(clientId);
    if (!fresh && hit && Date.now() - hit.at < BUYER_TTL_MS) return hit.req;
    const req = this.http
      .get<BuyerProposal | null>(`/api/billing/buyer/${clientId}`)
      .pipe(tap({ error: () => this.buyers.delete(clientId) }), shareReplay(1));
    this.buyers.set(clientId, { at: Date.now(), req });
    return req;
  }

  /** Al cerrar el cobro se olvidan: el próximo trae lo que tenga la ficha en ese momento */
  forgetBuyers(): void {
    this.buyers.clear();
  }

  /**
   * Nombre de un RUC o DNI (lo que tiene la clínica o APISPERU); null = escribirlo a mano.
   * Lo encontrado se recuerda un rato: escribir otra vez el mismo número no vuelve a consultar.
   * Lo no encontrado no se recuerda (pudo ser SUNAT caído).
   */
  lookup(type: 'RUC' | 'DNI', number: string): Observable<LookupResult | null> {
    const key = `${type}:${number}`;
    const hit = this.lookups.get(key);
    if (hit && Date.now() - hit.at < LOOKUP_TTL_MS) return hit.req;
    const req = this.http
      .get<LookupResult | null>('/api/billing/lookup', { params: { type, number } })
      .pipe(
        tap({
          next: (r) => {
            if (!r || !Object.keys(r).length) this.lookups.delete(key);
          },
          error: () => this.lookups.delete(key),
        }),
        shareReplay(1),
      );
    this.lookups.set(key, { at: Date.now(), req });
    return req;
  }

  /** Datos de la hoja A4 del comprobante */
  print(id: number): Observable<PrintDocument> {
    return this.http.get<PrintDocument>(`/api/billing/documents/${id}/print`);
  }

  /** Cambia una boleta por factura (nota de crédito + factura nueva) */
  /** Boleta o factura de una nota de venta (sin cobrar de nuevo) */
  issueFromSaleNote(
    receiptId: number,
    document: 'BOLETA' | 'FACTURA',
    buyer?: BuyerInput,
  ): Observable<DocumentSummary> {
    return this.http.post<DocumentSummary>(`/api/billing/sale-notes/${receiptId}/issue`, {
      document,
      ...(buyer ? { buyer } : {}),
    });
  }

  toFactura(id: number, buyer: BuyerInput): Observable<{ id: number; code: string }> {
    return this.http.post<{ id: number; code: string }>(`/api/billing/documents/${id}/factura`, {
      buyer,
    });
  }

  /** Corrige un comprobante rechazado: otro del mismo tipo con el DNI, RUC o nombre corregido */
  reissue(id: number, buyer: BuyerInput): Observable<{ id: number; code: string }> {
    return this.http.post<{ id: number; code: string }>(`/api/billing/documents/${id}/reissue`, {
      buyer,
    });
  }

  /** Registro de ventas del periodo en Excel, para el contador */
  report(from: string, to: string): Observable<Blob> {
    return this.http.get('/api/billing/report', {
      params: { from, to },
      responseType: 'blob',
    });
  }
}
