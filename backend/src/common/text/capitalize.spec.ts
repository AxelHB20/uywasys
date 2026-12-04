import { describe, expect, it } from 'vitest';
import { capitalizeFirst, trimCapitalized } from './capitalize.js';

describe('capitalizeFirst', () => {
  it('pone en mayúscula solo la primera letra si está en minúscula', () => {
    expect(capitalizeFirst('consulta general')).toBe('Consulta general');
    expect(capitalizeFirst('ñame')).toBe('Ñame');
    expect(capitalizeFirst('échale')).toBe('Échale');
  });

  it('no cambia lo que ya está bien ni lo que empieza con número o símbolo', () => {
    expect(capitalizeFirst('INYECTABLE ALERGIA')).toBe('INYECTABLE ALERGIA');
    expect(capitalizeFirst('Vacuna cuadruple')).toBe('Vacuna cuadruple');
    expect(capitalizeFirst('3 en 1')).toBe('3 en 1');
    expect(capitalizeFirst('')).toBe('');
  });

  it('en el DTO también quita espacios', () => {
    expect(trimCapitalized({ value: '  tratamiento2 ' })).toBe('Tratamiento2');
    expect(trimCapitalized({ value: 5 })).toBe(5);
  });
});
