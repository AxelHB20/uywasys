import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SaleNote, SaleNotesPage } from '../../core/services/cash.models';
import { stubDialog, tick } from '../../shared/testing';
import { SaleNotesPage as Page } from './sale-notes.page';

const row = (id: number, voided = false): SaleNote => ({
  id,
  code: `NV-${String(id).padStart(6, '0')}`,
  createdAt: '2026-12-07T15:12:00Z',
  client: { id: 7, name: 'Rosa Quispe', docType: 'DNI', docNumber: '45678912', walkIn: false },
  total: 150,
  voided,
  cashier: 'Carmen',
  methods: ['YAPE'],
});

describe('SaleNotesPage', () => {
  let http: HttpTestingController;
  beforeAll(stubDialog);
  afterEach(() => http.verify());

  async function render(page: Partial<SaleNotesPage>, billing = true) {
    TestBed.configureTestingModule({
      imports: [Page],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(Page);
    fixture.detectChanges();
    http.expectOne('/api/billing/status').flush({ enabled: billing, simulated: false });
    http
      .expectOne((r) => r.url === '/api/cash/receipts')
      .flush({ items: [], total: 0, page: 1, pageSize: 50, totals: null, ...page });
    await tick();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('cada nota vigente tiene "Emitir boleta"; la anulada no. Sin totales si no es administrador', async () => {
    const el = await render({ items: [row(168), row(167, true)], total: 2 });
    const buttons = [...el.querySelectorAll('[data-testid="issue-sale-note"]')];
    expect(buttons.map((b) => b.getAttribute('aria-label'))).toEqual([
      'Emitir boleta o factura de NV-000168',
    ]);
    expect(el.querySelector('[aria-label="Resumen del periodo"]')).toBeNull();
    expect(el.textContent).toContain('usa Emitir boleta en su fila');
  });

  it('sin facturación activa no se ofrece emitir', async () => {
    const el = await render({ items: [row(168)], total: 1 }, false);
    expect(el.querySelector('[data-testid="issue-sale-note"]')).toBeNull();
  });

  it('el administrador ve los totales', async () => {
    const el = await render({
      items: [row(168)],
      total: 1,
      totals: { activeCount: 1, activeTotal: 150, voidedCount: 0, voidedTotal: 0 },
    });
    expect(el.querySelector('[aria-label="Resumen del periodo"]')!.textContent).toContain(
      'S/ 150.00',
    );
  });

  it('buscar una nota que ya tiene boleta: dice cuál y lleva a ella', async () => {
    const el = await render({
      issued: {
        code: 'NV-000166',
        receiptId: 66,
        collectedAt: '2026-12-05T07:34:00Z',
        document: { id: 9, type: 'BOLETA', code: 'B001-00000159', issueDate: '2026-12-08' },
      },
    });
    const card = el.querySelector('[data-testid="sale-note-issued"]')!;
    const text = card.textContent!.replace(/\s+/g, ' ');
    expect(text).toContain('NV-000166 ya tiene boleta');
    expect(text).toContain('boleta B001-00000159 el 08/12/2026');
    expect(text).toContain('El cobro fue el 05/12/2026');
    const links = [...card.querySelectorAll('a')].map((a) => a.getAttribute('href'));
    expect(links).toContain('/caja/tickets/66');
    expect(links.some((h) => h?.startsWith('/comprobantes?q=B001-00000159'))).toBe(true);
  });
});
