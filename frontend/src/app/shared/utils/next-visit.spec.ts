import {
  addMonthsTo,
  howToBook,
  isoWeekday,
  nextVisitError,
  nextVisitSentence,
  relativeDays,
  weekdayDate,
} from './next-visit';

describe('próxima cita recomendada', () => {
  it('escribe la fecha con su día de la semana', () => {
    expect(weekdayDate('2026-12-16')).toBe('miércoles 16/12/2026');
    expect(weekdayDate('2027-01-09')).toBe('sábado 09/01/2027');
  });

  it('cuenta desde hoy: mañana, días y meses', () => {
    expect(relativeDays('2026-12-09', '2026-12-10')).toBe('mañana');
    expect(relativeDays('2026-12-09', '2026-12-16')).toBe('en 7 días');
    expect(relativeDays('2026-12-09', '2027-01-09')).toBe('en 1 mes');
    expect(relativeDays('2026-12-09', '2027-03-09')).toBe('en 3 meses');
  });

  it('un mes después de un 31 cae en el último día del mes siguiente', () => {
    expect(addMonthsTo('2027-01-31', 1)).toBe('2027-02-28');
    expect(addMonthsTo('2026-12-09', 1)).toBe('2027-01-09');
  });

  it('el texto para el dueño dice que es una recomendación y dónde se reserva', () => {
    expect(nextVisitSentence('Toffee', '2026-12-16', '2026-12-09')).toBe(
      'Toffee debe volver el miércoles 16/12/2026 (en 7 días)',
    );
    expect(howToBook('987000111')).toBe(
      'Para reservar tu cita, acércate a recepción o llama al 987 000 111.',
    );
    expect(howToBook(null)).toBe('Para reservar tu cita, acércate a recepción.');
  });

  it('solo desde mañana y dentro de un año', () => {
    expect(nextVisitError('2026-12-09', '2026-12-09')).toBe(
      'Esa fecha ya pasó: elige una desde mañana.',
    );
    expect(nextVisitError('2026-12-01', '2026-12-09')).toContain('ya pasó');
    expect(nextVisitError('2027-12-10', '2026-12-09')).toBe(
      'Elige una fecha dentro del próximo año.',
    );
    expect(nextVisitError('2026-02-30', '2026-01-09')).toBe('La fecha no es válida');
    expect(nextVisitError('2026-12-10', '2026-12-09')).toBeNull();
    expect(nextVisitError('2027-12-09', '2026-12-09')).toBeNull();
  });

  it('el domingo es el día 7 del horario de la clínica', () => {
    expect(isoWeekday('2026-12-13')).toBe(7);
    expect(isoWeekday('2026-12-14')).toBe(1);
  });
});
