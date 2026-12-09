import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ReceiptTicket } from '../../core/services/cash.models';
import { stubDialog } from '../../shared/testing';
import { dayMonth, limaToday } from '../../shared/utils/dates';
import { SaleNoteIssueComponent } from './sale-note-issue.component';

const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();

function note(overrides: Partial<ReceiptTicket> = {}): ReceiptTicket {
  return {
    id: 44,
    number: 168,
    code: 'NV-000168',
    status: 'ACTIVE',
    createdAt: daysAgo(1),
    voidedAt: null,
    voidReason: null,
    legend: '',
    document: null,
    clinic: {
      name: 'Veterinaria Demo',
      ruc: null,
      address: null,
      phone: null,
      logoUrl: null,
      openingHours: [],
    },
    client: {
      id: 7,
      number: 12,
      name: 'Rosa Quispe Mamani',
      docType: 'DNI',
      docNumber: '45678912',
      walkIn: false,
      phone: null,
    },
    cashier: 'Carmen',
    register: 'Caja principal',
    lines: [
      {
        chargeId: 1,
        description: 'Ecografía abdominal',
        quantity: 1,
        unitPrice: 120,
        discount: 0,
        total: 120,
        paid: 120,
      },
    ],
    totals: {
      taxed: 0,
      exempt: 0,
      unaffected: 0,
      igv: 0,
      lines: 120,
      paid: 120,
      change: 0,
      balance: 0,
    },
    payments: [{ method: 'YAPE', label: 'Yape', amount: 120, tendered: null, operationCode: null }],
    ...overrides,
  };
}

describe('SaleNoteIssueComponent', () => {
  let http: HttpTestingController;
  beforeAll(stubDialog);
  afterEach(() => http.verify());

  function render(data: ReceiptTicket, simulated = false) {
    TestBed.configureTestingModule({
      imports: [SaleNoteIssueComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(SaleNoteIssueComponent);
    const issued = vi.fn();
    fixture.componentInstance.issued.subscribe(issued);
    fixture.componentRef.setInput('receiptId', 44);
    fixture.detectChanges();
    http.expectOne('/api/billing/status').flush({ enabled: true, simulated });
    http.expectOne('/api/cash/receipts/44').flush(data);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    const text = () => el.textContent!.replace(/\s+/g, ' ');
    const submit = () =>
      el.querySelector<HTMLButtonElement>('[data-testid="sale-note-issue-submit"]')!;
    return { fixture, el, text, submit, issued };
  }

  it('venta de ayer: lo cobrado, a nombre del cliente y la fecha de la venta en una línea; no cobra de nuevo', () => {
    const { fixture, el, text, submit, issued } = render(note());
    const day = dayMonth(daysAgo(1));
    expect(text()).toContain('Boleta o factura de NV\u2011000168');
    expect(text()).toContain('Rosa Quispe Mamani · cobrado el');
    expect(text()).toContain('con Yape');
    expect(text()).toContain('Ecografía abdominal');
    expect(text()).toContain('A nombre de Rosa Quispe Mamani · DNI 45678912');
    expect(text()).toContain(`La boleta sale con fecha ${day}, el día de la venta.`);
    expect(text()).toContain('No se cobra de nuevo');
    expect(submit().textContent).toContain(`Emitir boleta del ${day}`);
    // Sin el aviso amarillo cuando todo es normal
    expect(el.querySelector('[data-testid="issue-date"]')!.className).not.toContain('amber');

    submit().click();
    fixture.detectChanges();
    expect(submit().textContent).toContain('Emitiendo');
    expect(submit().disabled).toBe(true);
    const req = http.expectOne('/api/billing/sale-notes/44/issue');
    expect(req.request.body).toEqual({ document: 'BOLETA' });
    req.flush({ id: 9, code: 'B001-00000159', receiptId: 44 });
    expect(issued).toHaveBeenCalledWith(expect.objectContaining({ code: 'B001-00000159' }));
  });

  it('más antigua que anteayer: aviso de que sale con la fecha de hoy; de otro mes, avisar al contador', () => {
    const old = new Date(Date.now() - 40 * 86_400_000).toISOString();
    const { el, text, submit } = render(note({ createdAt: old }));
    const box = el.querySelector('[data-testid="issue-date"]')!;
    expect(box.className).toContain('amber');
    expect(text()).toContain(`fecha de hoy (${dayMonth(limaToday())})`);
    expect(text()).toContain('pasaron más de 2 días');
    expect(text()).toContain('Avísale al contador');
    expect(text()).not.toContain('IGV');
    expect(submit().textContent).toContain(`del ${dayMonth(limaToday())}`);
  });

  it('abono: la boleta es solo por lo que pagó ese día', () => {
    const { text } = render(
      note({
        lines: [
          {
            chargeId: 1,
            description: 'Hospitalización (día)',
            quantity: 1,
            unitPrice: 240,
            discount: 0,
            total: 240,
            paid: 50,
          },
        ],
        totals: {
          taxed: 0,
          exempt: 0,
          unaffected: 0,
          igv: 0,
          lines: 240,
          paid: 50,
          change: 0,
          balance: 190,
        },
      }),
    );
    expect(text()).toContain('Pagó en este cobro');
    expect(text()).toContain('Es un abono: la boleta es solo por los S/ 50.00 que pagó ese día.');
  });

  it('otra persona ya la emitió: lo dice y ofrece ver la boleta', () => {
    const { fixture, text, submit, el } = render(note());
    submit().click();
    http.expectOne('/api/billing/sale-notes/44/issue').flush(
      {
        message:
          'Esta nota de venta ya tiene boleta B001-00000159: la emitió Carmen. No hace falta emitir otra.',
      },
      { status: 409, statusText: 'Conflict' },
    );
    fixture.detectChanges();
    expect(text()).toContain('ya tiene boleta B001-00000159: la emitió Carmen');
    const buttons = [...el.querySelectorAll('button')].map((b) => b.textContent?.trim());
    expect(buttons).toContain('Ver boleta');
    expect(buttons).toContain('Cerrar');
  });

  it('en simulación lo dice junto a "Comprobante"', () => {
    const { text } = render(note(), true);
    expect(text()).toContain('Simulación');
  });
});
