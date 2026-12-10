import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PrescriptionPrint } from '../../core/services/medical.models';
import { limaToday } from '../../shared/utils/dates';
import { addDaysTo, weekdayDate } from '../../shared/utils/next-visit';
import { PrescriptionPrintPage } from './prescription-print.page';

const rx = (extra: Partial<PrescriptionPrint> = {}): PrescriptionPrint =>
  ({
    id: 4,
    code: 'RX-00737',
    notes: 'Limpieza de oídos cada día.',
    createdAt: new Date().toISOString(),
    voidedAt: null,
    voidReason: null,
    vet: { id: 2, fullName: 'Dra. Lucía Ruiz Paredes', licenseNumber: '08451' },
    items: [
      {
        drug: 'Otomax gotas óticas',
        dose: '5 gotas',
        route: 'Ótica',
        frequency: 'cada 12 horas',
        duration: '7 días',
        instructions: null,
        controlled: false,
      },
    ],
    clinic: { name: 'Huellitas', address: 'Av. Lima 245', phone: '987000111', logoUrl: null },
    pet: {
      id: 3,
      number: 35,
      name: 'Toffee',
      species: 'DOG',
      breed: 'Poodle',
      sex: 'FEMALE',
      birthDate: null,
      weightKg: 5.2,
      allergies: null,
    },
    client: { id: 7, name: 'Ricardo Mamani', phone: '987000333', docType: null, docNumber: null },
    ...extra,
  }) as unknown as PrescriptionPrint;

describe('PrescriptionPrintPage (receta impresa)', () => {
  let http: HttpTestingController;
  function render(data: PrescriptionPrint) {
    TestBed.configureTestingModule({
      imports: [PrescriptionPrintPage],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(PrescriptionPrintPage);
    fixture.componentRef.setInput('id', '4');
    fixture.detectChanges();
    http.expectOne('/api/prescriptions/4').flush(data);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }
  afterEach(() => http.verify());

  it('con próxima cita: la recomendación del médico y dónde reservarla', () => {
    const day = addDaysTo(limaToday(), 7);
    const box = render(rx({ nextVisitOn: day })).querySelector('[data-next-visit]')!;
    const text = box.textContent!.replace(/\s+/g, ' ');
    expect(text).toContain('PRÓXIMA CITA · RECOMENDACIÓN DEL MÉDICO');
    expect(text).toContain(`Toffee debe volver el ${weekdayDate(day)} (en 7 días).`);
    expect(text).toContain('Para reservar tu cita, acércate a recepción o llama al 987 000 111.');
  });

  it('sin próxima cita la receta queda igual', () => {
    expect(render(rx({ nextVisitOn: null })).querySelector('[data-next-visit]')).toBeNull();
  });
});
