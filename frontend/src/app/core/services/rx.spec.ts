import { describe, expect, it } from 'vitest';
import {
  displayDrug,
  dosesCountable,
  kindFromName,
  posology,
  rxKindInfo,
  splitRoute,
  tidySentence,
} from './rx';

const item = (dose: string, route: string | null, frequency: string, duration: string) => ({
  dose,
  route,
  frequency,
  duration,
});

describe('rx: tipo de medicamento', () => {
  it('reconoce el tipo por el nombre y la presentación', () => {
    expect(kindFromName('Sulfadiazina de plata crema 1 %')).toBe('topical');
    expect(kindFromName('Gentamicina + betametasona gotas óticas')).toBe('otic');
    expect(kindFromName('Tobramicina colirio')).toBe('eye');
    expect(kindFromName('Pipeta antipulgas 10-20 kg')).toBe('pipette');
    expect(kindFromName('Clorhexidina shampoo')).toBe('shampoo');
    expect(kindFromName('Amoxicilina suspensión')).toBe('liquid');
    expect(kindFromName('Meloxicam', 'TABLET')).toBe('tablet');
    expect(kindFromName('Otomax')).toBeNull();
    expect(kindFromName('Dermicare 50 g Tubo')).toBe('topical');
    expect(kindFromName('Probiótico sobre')).toBe('powder');
    expect(kindFromName('Polvo cicatrizante')).toBe('topical');
    expect(kindFromName('Clorhexidina spray')).toBe('spray');
    expect(kindFromName('Collar antipulgas')).toBe('collar');
    expect(kindFromName('Terramicina ungüento oftálmico')).toBe('eye');
    // Lo que trae adentro manda sobre el envase; el gel oral se toma
    expect(kindFromName('Meloxicam Sobre x 10 tabletas')).toBe('tablet');
    expect(kindFromName('Omeprazol Tubo x 14 cápsulas')).toBe('tablet');
    expect(kindFromName('Malta gel oral')).toBe('liquid');
    expect(kindFromName('Pasta oral antiparasitaria')).toBe('liquid');
  });

  it('si el nombre no lo dice, manda la vía; si la vía es de otra familia, también', () => {
    expect(rxKindInfo('Otomax', 'Ótica')?.kind).toBe('otic');
    expect(rxKindInfo('Producto X', 'Tópica · la zona afectada')?.kind).toBe('topical');
    expect(rxKindInfo('Ketoprofeno', 'Subcutánea')?.kind).toBe('injectable');
    expect(rxKindInfo('Gotas óticas X', 'Oftálmica')?.kind).toBe('eye');
    expect(rxKindInfo('Crema X', 'Tópica')?.kind).toBe('topical');
    expect(rxKindInfo('Meloxicam', 'Oral', 'TABLET')?.kind).toBe('tablet');
    expect(rxKindInfo('Algo', null)).toBeNull();
    // El tipo elegido por el médico manda si la vía es de la misma familia
    expect(rxKindInfo('Dermicare', 'Oral', null, 'tablet')?.kind).toBe('tablet');
    expect(rxKindInfo('Dermicare', 'Ótica', null, 'topical')?.kind).toBe('otic');
  });

  it('solo se calcula cuánto entregar en tabletas', () => {
    expect(dosesCountable(rxKindInfo('Meloxicam', 'Oral', 'TABLET'), '1 tableta')).toBe(true);
    expect(dosesCountable(rxKindInfo('Gotas óticas', 'Ótica'), '4 gotas')).toBe(false);
    expect(dosesCountable(rxKindInfo('Crema', 'Tópica'), 'Capa fina')).toBe(false);
    expect(dosesCountable(rxKindInfo('Producto', 'Oral', 'UNIT'), '1 tableta')).toBe(true);
    expect(dosesCountable(rxKindInfo('Producto', 'Oral', 'UNIT'), '5 ml')).toBe(false);
  });

  it('separa la vía del lugar', () => {
    expect(splitRoute('Ótica · ambos oídos')).toEqual({ base: 'Ótica', site: 'ambos oídos' });
    expect(splitRoute(null)).toEqual({ base: '', site: '' });
  });
});

describe('rx: frase completa', () => {
  it('tableta, crema, gotas, pipeta, colirio, inyectable y uso continuo', () => {
    expect(posology(item('1 tableta', 'Oral', 'Cada 12 horas', '7 días'))).toBe(
      'Dar 1 tableta por vía oral, cada 12 horas, por 7 días.',
    );
    expect(
      posology(item('Capa fina', 'Tópica · la zona afectada', 'Cada 12 horas', '7 días')),
    ).toBe('Aplicar una capa fina en la zona afectada, cada 12 horas, por 7 días. Uso externo.');
    expect(posology(item('4 gotas', 'Ótica · ambos oídos', 'Cada 12 horas', '10 días'))).toBe(
      'Aplicar 4 gotas en ambos oídos, cada 12 horas, por 10 días. Uso externo.',
    );
    expect(
      posology(
        item('1 pipeta', 'Tópica · la nuca, directo sobre la piel', 'Una vez al mes', '3 meses'),
      ),
    ).toBe(
      'Aplicar 1 pipeta en la nuca, directo sobre la piel, una vez al mes, por 3 meses. Uso externo.',
    );
    expect(posology(item('1 tableta', 'Oral', 'Cada 12 horas', 'Uso continuo'))).toBe(
      'Dar 1 tableta por vía oral, cada 12 horas. Uso continuo: no suspender sin indicación del veterinario.',
    );
    expect(posology(item('1 gota', 'Oftálmica · ambos ojos', 'Cada 8 horas', '5 días'))).toBe(
      'Aplicar 1 gota en ambos ojos, cada 8 horas, por 5 días.',
    );
    expect(posology(item('0,5 ml', 'Subcutánea', 'Dosis única', '1 día'))).toBe(
      'Administrar 0,5 ml por vía subcutánea, dosis única, por 1 día.',
    );
  });

  it('sobre, spray, collar, ungüento de ojos e inhalada', () => {
    expect(posology(item('1 sobre', 'Oral', 'Cada 24 horas', '7 días'))).toBe(
      'Dar 1 sobre mezclado en la comida, cada 24 horas, por 7 días.',
    );
    expect(
      posology(item('2 disparos', 'Tópica · la zona afectada', 'Cada 12 horas', '5 días')),
    ).toBe('Aplicar 2 disparos en la zona afectada, cada 12 horas, por 5 días. Uso externo.');
    expect(posology(item('1 collar', 'Tópica · el cuello', '', '8 meses'))).toBe(
      'Colocar 1 collar en el cuello, por 8 meses. Uso externo.',
    );
    expect(
      posology(item('1 cm de ungüento', 'Oftálmica · el ojo izquierdo', 'Cada 8 horas', '5 días')),
    ).toBe('Aplicar 1 cm de ungüento en el ojo izquierdo, cada 8 horas, por 5 días.');
    expect(posology(item('2 puffs', 'Inhalada', 'Cada 12 horas', '7 días'))).toBe(
      'Administrar 2 puffs por vía inhalada, cada 12 horas, por 7 días.',
    );
  });

  it('mayúsculas: lo escrito con la tecla de mayúsculas se ve normal; lo mezclado se respeta', () => {
    expect(
      posology(item('CAPA FINA', 'TÓPICA · LA ZONA AFECTADA', 'CADA 12 HORAS', '7 DÍAS')),
    ).toBe('Aplicar una capa fina en la zona afectada, cada 12 horas, por 7 días. Uso externo.');
    expect(posology(item('1 tableta de 5 mg', 'Oral', 'Cada 12 horas', '7 días'))).toBe(
      'Dar 1 tableta de 5 mg por vía oral, cada 12 horas, por 7 días.',
    );
    expect(displayDrug('DERMICARE6')).toBe('Dermicare6');
    expect(displayDrug('AMOXICILINA 500 MG')).toBe('Amoxicilina 500 MG');
    expect(displayDrug('Vitamina B12')).toBe('Vitamina B12');
    expect(displayDrug('NaCl 0,9 %')).toBe('NaCl 0,9 %');
    expect(tidySentence('LIMPIAR LA ZONA  ANTES')).toBe('Limpiar la zona antes');
    expect(tidySentence('Con comida')).toBe('Con comida');
  });

  it('recetas viejas: no repite el verbo y, si la vía no se reconoce, queda como antes', () => {
    expect(posology(item('Aplicar en la herida', 'Tópica', 'Cada 12 horas', '5 días'))).toBe(
      'Aplicar en la herida, cada 12 horas, por 5 días. Uso externo.',
    );
    expect(posology(item('2 puffs', 'Nebulizada', 'Cada 12 horas', '7 días'))).toBe(
      '2 puffs · nebulizada · cada 12 horas · 7 días',
    );
    expect(posology(item('1 tableta', null, 'Cada 24 horas', '5 días'))).toBe(
      '1 tableta · cada 24 horas · 5 días',
    );
    expect(
      posology(item('Bañar con el shampoo', 'Tópica', 'Una vez por semana', '4 semanas')),
    ).toBe('Bañar con el shampoo, una vez por semana, por 4 semanas. Uso externo.');
  });
});
