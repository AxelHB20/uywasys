import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { ReceiptTicket } from '../../core/services/cash.models';
import { SaleNotePrintPage } from './sale-note-print.page';

const base: ReceiptTicket = {
  id: 44,
  number: 2,
  code: 'NV-000002',
  status: 'ACTIVE',
  createdAt: '2026-10-28T17:26:00Z',
  voidedAt: null,
  voidReason: null,
  legend: 'No es comprobante de pago.',
  document: null,
  clinic: {
    name: 'Veterinaria Demo',
    ruc: '20123456789',
    address: 'Av. Lima 123',
    phone: null,
    logoUrl: null,
    openingHours: [],
  },
  client: {
    id: 7,
    number: 12,
    name: 'Rosa Quispe',
    docType: 'DNI',
    docNumber: '45678912',
    walkIn: false,
    phone: '987654321',
  },
  cashier: 'Ana',
  register: 'Caja principal',
  lines: [
    {
      chargeId: 1,
      description: 'Consulta general',
      quantity: 1,
      unitPrice: 50,
      discount: 0,
      total: 50,
      paid: 50,
    },
    {
      chargeId: 2,
      description: 'Vacunación',
      quantity: 1,
      unitPrice: 60,
      discount: 0,
      total: 60,
      paid: 30,
    },
  ],
  totals: {
    taxed: 93.22,
    exempt: 0,
    unaffected: 0,
    igv: 16.78,
    lines: 110,
    paid: 80,
    change: 0,
    balance: 30,
  },
  payments: [
    { method: 'CASH', label: 'Efectivo', amount: 80, tendered: null, operationCode: null },
  ],
};

describe('SaleNotePrintPage', () => {
  let http: HttpTestingController;

  function render(ticket: ReceiptTicket) {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(SaleNotePrintPage);
    fixture.componentRef.setInput('id', '44');
    fixture.detectChanges();
    http.expectOne('/api/cash/receipts/44').flush(ticket);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  afterEach(() => http.verify());

  it('A4 de nota de venta: sin IGV ni QR, con abono (pagado y saldo) y aviso de documento interno', () => {
    const el = render(base);
    const text = el.querySelector('article')!.textContent!;
    for (const part of [
      'Nota de venta',
      'NV-000002',
      'Rosa Quispe',
      'Pagado',
      'S/ 80.00',
      'Saldo pendiente',
      'S/ 30.00',
      'No es comprobante de pago',
    ])
      expect(text).toContain(part);
    for (const part of ['IGV', 'Op. gravada', 'sunat', 'Boleta', 'RUC 20123456789'])
      expect(text.toLowerCase()).not.toContain(part.toLowerCase());
    expect(el.querySelector('img[alt*="QR"]')).toBeNull();
    expect(el.querySelector<HTMLInputElement>('#wa-phone')!.value).toBe('987654321');
  });

  it('anulada: sello y motivo, sin saldo; "Cliente varios" sin celular de relleno', () => {
    const el = render({
      ...base,
      status: 'VOID',
      voidedAt: '2026-10-28T18:00:00Z',
      voidReason: 'Cobro duplicado',
      client: {
        ...base.client,
        name: 'Cliente varios',
        walkIn: true,
        phone: '000000000',
        docNumber: null,
      },
    });
    const text = el.querySelector('article')!.textContent!;
    expect(text).toContain('Anulada');
    expect(text).toContain('Cobro duplicado');
    expect(text).not.toContain('Saldo pendiente');
    expect(el.querySelector<HTMLInputElement>('#wa-phone')!.value).toBe('');
  });

  it('si el cobro ya tiene boleta (p. ej. se emitió desde la nota de venta), abre el A4 de la boleta', () => {
    const navigate = vi.spyOn(Router.prototype, 'navigate').mockResolvedValue(true);
    const el = render({
      ...base,
      document: { id: 9, code: 'B001-00000006' } as ReceiptTicket['document'],
    });
    expect(navigate).toHaveBeenCalledWith(['/comprobantes', 9, 'a4'], { replaceUrl: true });
    expect(el.querySelector('article')).toBeNull();
    navigate.mockRestore();
  });
});
