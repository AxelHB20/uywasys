import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ChangeDetectorRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PrescriptionFormComponent } from './prescription-form.component';

type Form = {
  addProduct(o: unknown): void;
  items: {
    controls: { controls: Record<string, { value: unknown; setValue(v: unknown): void }> }[];
  };
};

function render(inputs: Record<string, unknown> = {}) {
  TestBed.configureTestingModule({
    imports: [PrescriptionFormComponent],
    providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
  });
  const http = TestBed.inject(HttpTestingController);
  const fixture = TestBed.createComponent(PrescriptionFormComponent);
  fixture.componentRef.setInput('visitId', 7);
  for (const [k, v] of Object.entries(inputs)) fixture.componentRef.setInput(k, v);
  fixture.detectChanges();
  http.match(() => true).forEach((r) => r.flush([]));
  fixture.detectChanges();
  // OnPush: lo que el médico toca marca la vista; en la prueba se marca a mano
  const cdr = fixture.componentRef.injector.get(ChangeDetectorRef);
  const original = fixture.detectChanges.bind(fixture);
  fixture.detectChanges = () => {
    cdr.markForCheck();
    original();
  };
  return {
    fixture,
    el: fixture.nativeElement as HTMLElement,
    cmp: fixture.componentInstance as unknown as Form,
  };
}

const option = (drug: string, presentation: string, unit: string, factor = 1) => ({
  productId: 1,
  presentationId: 2,
  presentation,
  price: 20,
  controlled: false,
  stock: 10,
  drug,
  factor,
  unit,
});

const button = (el: HTMLElement, text: string) =>
  [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === text)!;

describe('PrescriptionFormComponent (receta profesional)', () => {
  it('muestra peso y alergias a la vista mientras se receta', () => {
    const { el } = render({
      petName: 'Toby',
      allergies: 'penicilina',
      weightKg: 12.4,
      weightToday: true,
    });
    const strip = el.querySelector('[data-rx-patient]')!;
    expect(strip.textContent?.replace(/\s+/g, ' ')).toContain('Toby');
    expect(strip.textContent).toContain('12.4 kg');
    expect(strip.textContent).toContain('(pesado hoy)');
    expect(strip.textContent).toContain('Alergias: penicilina');
  });

  it('crema: vía, cantidad y lugar ya puestos, frase completa y sin calcular tubos', () => {
    const { fixture, el, cmp } = render();
    cmp.addProduct(option('Sulfadiazina de plata crema 1 %', 'Tubo 30 g', 'UNIT'));
    const g = cmp.items.controls[0].controls;
    g['frequency'].setValue('Cada 12 horas');
    g['duration'].setValue('7 días');
    fixture.detectChanges();
    expect(g['route'].value).toBe('Tópica · la zona afectada');
    expect(g['dose'].value).toBe('Capa fina');
    expect(g['quantity'].value).toBe(1);
    expect(el.querySelector('[data-rx-preview]')?.textContent).toContain(
      'Aplicar una capa fina en la zona afectada, cada 12 horas, por 7 días. Uso externo.',
    );
  });

  it('gotas por la vía: los botones llenan la casilla y el lugar se puede cambiar o quitar', () => {
    const { fixture, el, cmp } = render();
    cmp.addProduct(option('Otomax', 'Frasco 15 ml', 'UNIT'));
    fixture.detectChanges();
    const g = cmp.items.controls[0].controls;
    // Sin reconocer el nombre manda la vía (Oral por defecto)
    expect(el.querySelector('[data-rx-chips]')?.textContent).toContain('½ tableta');
    g['route'].setValue('Ótica');
    fixture.detectChanges();
    button(el, '4 gotas').click();
    button(el, 'Oído derecho').click();
    fixture.detectChanges();
    expect(g['dose'].value).toBe('4 gotas');
    expect(g['route'].value).toBe('Ótica · el oído derecho');
    expect(button(el, 'Oído derecho').getAttribute('aria-pressed')).toBe('true');
    button(el, 'Oído derecho').click();
    fixture.detectChanges();
    expect(g['route'].value).toBe('Ótica');
    // El médico puede escribir lo que quiera: se respeta
    g['dose'].setValue('3 gotas tibias');
    fixture.detectChanges();
    expect(el.querySelector('[data-rx-preview]')?.textContent).toContain('Aplicar 3 gotas tibias');
  });

  it('tabletas: sigue calculando cuánto entregar', () => {
    const { fixture, cmp } = render();
    cmp.addProduct(option('Meloxicam 1 mg', 'Tableta', 'TABLET'));
    const g = cmp.items.controls[0].controls;
    g['dose'].setValue('1 tableta');
    g['frequency'].setValue('Cada 12 horas');
    g['duration'].setValue('5 días');
    fixture.detectChanges();
    expect(g['route'].value).toBe('Oral');
    expect(g['quantity'].value).toBe(10);
  });

  it('uso continuo: no calcula y la frase lo dice; las indicaciones rápidas se agregan una vez', () => {
    const { fixture, el, cmp } = render();
    cmp.addProduct(option('Enalapril 5 mg', 'Tableta', 'TABLET'));
    const g = cmp.items.controls[0].controls;
    g['dose'].setValue('1 tableta');
    g['frequency'].setValue('Cada 12 horas');
    g['duration'].setValue('Uso continuo');
    fixture.detectChanges();
    expect(g['quantity'].value).toBe(1);
    expect(el.querySelector('[data-rx-preview]')?.textContent).toContain(
      'Uso continuo: no suspender sin indicación del veterinario.',
    );
    button(el, '+ Dar con comida').click();
    button(el, '+ Dar con comida').click();
    fixture.detectChanges();
    expect((el.querySelector('#rx-notes') as HTMLTextAreaElement).value).toBe('Dar con comida.');
  });
});
