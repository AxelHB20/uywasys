import { capitalizeFirst } from './text';

describe('capitalizeFirst', () => {
  it('solo corrige la primera letra en minúscula', () => {
    expect(capitalizeFirst('consulta general')).toBe('Consulta general');
    expect(capitalizeFirst('ñame')).toBe('Ñame');
    expect(capitalizeFirst('INYECTABLE ALERGIA')).toBe('INYECTABLE ALERGIA');
    expect(capitalizeFirst('Vacuna cuadruple')).toBe('Vacuna cuadruple');
    expect(capitalizeFirst('3 en 1')).toBe('3 en 1');
  });
});
