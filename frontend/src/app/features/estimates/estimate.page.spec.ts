import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SessionService } from '../../core/auth/session.service';
import { EstimatePrint } from '../../core/services/estimates.models';
import { tick } from '../../shared/testing';
import { EstimatePage, estimatePageRule } from './estimate.page';

const accepted: EstimatePrint = {
  id: 7,
  code: 'PR-00007',
  title: 'Castración canina',
  validUntil: '2099-01-01',
  notes: null,
  status: 'ACCEPTED',
  total: 350,
  taxable: 296.61,
  igv: 53.39,
  createdAt: '2026-11-06T15:00:00Z',
  decidedAt: '2026-11-06T16:00:00Z',
  decisionNote: null,
  visitId: null,
  convertedAt: null,
  pet: { id: 3, number: 3, name: 'Toby', species: 'DOG', breed: null, weightKg: null },
  client: { id: 2, name: 'Rosa Quispe', phone: '987654321', docType: null, docNumber: null },
  createdBy: { id: 1, fullName: 'Dra. Ruiz', licenseNumber: null },
  decidedBy: { id: 1, fullName: 'Dra. Ruiz' },
  items: [],
  clinic: { name: 'Huellitas', ruc: null, address: null, phone: null, logoUrl: null },
};

describe('EstimatePage (cargar un presupuesto aceptado)', () => {
  let http: HttpTestingController;

  async function render() {
    TestBed.configureTestingModule({
      imports: [EstimatePage],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(SessionService).user.set({
      id: 9,
      fullName: 'Carmen',
      email: 'c@uywa.pe',
      role: 'RECEPTION',
      mustChangePassword: false,
    } as never);
    const fixture = TestBed.createComponent(EstimatePage);
    fixture.componentRef.setInput('id', '7');
    fixture.detectChanges();
    http.expectOne('/api/estimates/7').flush(accepted);
    await tick();
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    [...el.querySelectorAll<HTMLButtonElement>('button')]
      .find((b) => b.textContent?.includes('Cargar a la atención'))!
      .click();
    fixture.detectChanges();
    return { fixture, el };
  }

  afterEach(() => http.verify());

  it('sin atención abierta no abre una por su cuenta: manda la mascota a la cola de hoy', async () => {
    const { fixture, el } = await render();
    http
      .expectOne((r) => r.url === '/api/visits' && r.params.get('petId') === '3')
      .flush({ items: [], total: 0, page: 1, pageSize: 20 });
    fixture.detectChanges();
    expect(el.textContent).toContain('Toby aún no está en atención');
    const send = [...el.querySelectorAll<HTMLButtonElement>('button')].find((b) =>
      b.textContent?.includes('Mandar a la cola de hoy'),
    )!;
    send.click();
    const req = http.expectOne('/api/queue');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      petId: 3,
      urgent: false,
      reason: 'PR-00007 · Castración canina',
    });
    req.flush({ id: 1 });
    http.expectNone((r) => r.url.includes('/convert'));
  });

  it('con la atención que abrió el veterinario, carga el presupuesto en ella', async () => {
    const { fixture, el } = await render();
    http
      .expectOne((r) => r.url === '/api/visits')
      .flush({
        items: [
          {
            id: 40,
            openedAt: '2026-11-07T14:00:00Z',
            reason: 'PR-00007 · Castración canina',
            attendedBy: { id: 1, fullName: 'Dra. Ruiz' },
          },
        ],
        total: 1,
        page: 1,
        pageSize: 20,
      });
    fixture.detectChanges();
    [...el.querySelectorAll<HTMLButtonElement>('button')]
      .find((b) => b.textContent?.includes('Cargar S/ 350.00'))!
      .click();
    const req = http.expectOne('/api/estimates/7/convert');
    expect(req.request.body).toMatchObject({ visitId: 40 });
    req.flush({ ...accepted, status: 'CONVERTED', visitId: 40 });
  });
});

describe('EstimatePage (documento)', () => {
  let http: HttpTestingController;
  const item = (id: number, discount: number) => ({
    id,
    careServiceId: 1,
    productId: null,
    presentationId: null,
    description: `Ítem ${id}`,
    quantity: 1,
    unitPrice: 100,
    discount,
    total: 100 - discount,
    igvAffectation: 'TAXED' as const,
    controlled: false,
  });

  async function render(items: ReturnType<typeof item>[]) {
    TestBed.configureTestingModule({
      imports: [EstimatePage],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(SessionService).user.set({
      id: 9,
      fullName: 'Carmen',
      email: 'c@uywa.pe',
      role: 'RECEPTION',
      mustChangePassword: false,
    } as never);
    const fixture = TestBed.createComponent(EstimatePage);
    fixture.componentRef.setInput('id', '7');
    fixture.detectChanges();
    http.expectOne('/api/estimates/7').flush({ ...accepted, status: 'PENDING', items });
    await tick();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  afterEach(() => http.verify());

  it('la columna «Dscto.» solo aparece si algún ítem tiene descuento', async () => {
    const plain = await render([item(1, 0), item(2, 0)]);
    const headers = [...plain.querySelectorAll('thead th')].map((t) => t.textContent?.trim());
    expect(headers).not.toContain('Dscto.');
    expect(plain.querySelector('tbody tr')!.children).toHaveLength(headers.length);
  });

  it('con descuento la columna se muestra', async () => {
    const el = await render([item(1, 0), item(2, 10)]);
    const headers = [...el.querySelectorAll('thead th')].map((t) => t.textContent?.trim());
    expect(headers).toContain('Dscto.');
    expect(el.querySelector('tbody tr')!.children).toHaveLength(headers.length);
  });

  it('en celular, primero la decisión: «No aceptó» y «Aceptó» van antes que WhatsApp e Imprimir', async () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [EstimatePage],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(SessionService).user.set({
      id: 9,
      fullName: 'Carmen',
      email: 'c@uywa.pe',
      role: 'ADMIN',
      mustChangePassword: false,
    } as never);
    const fixture = TestBed.createComponent(EstimatePage);
    fixture.componentRef.setInput('id', '7');
    fixture.detectChanges();
    http
      .expectOne('/api/estimates/7')
      .flush({ ...accepted, status: 'PENDING', items: [item(1, 0)] });
    await tick();
    fixture.detectChanges();
    const actions = (fixture.nativeElement as HTMLElement).querySelector(
      '[data-estimate-actions]',
    )!;
    const orderOf = (text: string) =>
      [...actions.children]
        .find((c) => c.textContent?.includes(text))!
        .className.match(/\border-(\d)\b/)![1];
    expect(orderOf('Aceptó')).toBe('1');
    expect(orderOf('No aceptó')).toBe('1');
    expect(orderOf('WhatsApp')).toBe('2');
    expect(orderOf('Imprimir')).toBe('3');
  });

  it('firma del dueño: el documento registrado sale impreso; si no hay, queda para llenar', async () => {
    const withDoc = await render([item(1, 0)]);
    const blank = withDoc.querySelector('[data-owner-sign]')!.textContent!;
    expect(blank).toContain('DNI: ________________');
    expect(blank).toContain('Fecha: ____/____/______');
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [EstimatePage],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(EstimatePage);
    fixture.componentRef.setInput('id', '7');
    fixture.detectChanges();
    http.expectOne('/api/estimates/7').flush({
      ...accepted,
      status: 'PENDING',
      items: [item(1, 0)],
      client: { ...accepted.client, docType: 'DNI', docNumber: '44993253' },
    });
    await tick();
    fixture.detectChanges();
    const sign = (fixture.nativeElement as HTMLElement).querySelector(
      '[data-owner-sign]',
    )!.textContent!;
    expect(sign).toContain('DNI 44993253');
    expect(sign).not.toContain('DNI: ____');
  });
});

describe('estimatePageRule (impresión)', () => {
  it('pone el código y «Hoja X de Y» al pie, y la continuación desde la hoja 2', () => {
    const rule = estimatePageRule(accepted);
    expect(rule).toContain('size: A4 portrait');
    expect(rule).toContain('"PR-00007 · Hoja " counter(page) " de " counter(pages)');
    expect(rule).toContain('"PR-00007 · Castración canina · Toby · continuación"');
    expect(rule).toContain('@page :first { @top-left { content: none; } }');
  });

  it('las comillas del título no rompen la regla', () => {
    expect(estimatePageRule({ ...accepted, title: 'Cirugía "urgente"' })).toContain(
      'Cirugía  urgente ',
    );
  });
});
