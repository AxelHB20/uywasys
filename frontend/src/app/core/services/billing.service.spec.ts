import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { BillingService } from './billing.service';

describe('BillingService (lo que se recuerda para no esperar dos veces)', () => {
  let service: BillingService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(BillingService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('datos de facturación: una consulta por cobro; "fresh" la renueva y cerrar el cobro la olvida', () => {
    const saved = { docNumber: '20601847834', name: 'OSYS', address: null, email: null };
    service.buyer(7, true).subscribe();
    http.expectOne('/api/billing/buyer/7').flush(saved);
    let got: unknown;
    service.buyer(7).subscribe((p) => (got = p));
    http.expectNone('/api/billing/buyer/7');
    expect(got).toEqual(saved);
    service.buyer(7, true).subscribe();
    http.expectOne('/api/billing/buyer/7').flush(null);
    service.forgetBuyers();
    service.buyer(7).subscribe();
    http.expectOne('/api/billing/buyer/7').flush(null);
  });

  it('búsqueda de RUC: lo encontrado no se vuelve a consultar; lo no encontrado, sí', () => {
    const found = {
      name: 'OSYS',
      address: null,
      status: 'ACTIVO',
      condition: 'HABIDO',
      source: 'APISPERU',
    };
    const lookup = (n: string) =>
      http.expectOne((r) => r.url === '/api/billing/lookup' && r.params.get('number') === n);
    service.lookup('RUC', '20601847834').subscribe();
    lookup('20601847834').flush(found);
    service.lookup('RUC', '20601847834').subscribe();
    http.expectNone((r) => r.url === '/api/billing/lookup');
    // Otro número sí consulta; si no se encontró (SUNAT caído), se vuelve a intentar
    service.lookup('RUC', '20131312955').subscribe();
    lookup('20131312955').flush(null);
    service.lookup('RUC', '20131312955').subscribe();
    lookup('20131312955').flush(found);
  });
});
