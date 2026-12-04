import { Directive, inject } from '@angular/core';
import { NgControl } from '@angular/forms';
import { capitalizeFirst } from '../utils/text';

/**
 * Al salir del campo pone la primera letra en mayúscula ("consulta general" → "Consulta general").
 * Solo si empieza en minúscula: lo demás queda como lo escribieron. El servidor hace lo mismo.
 */
@Directive({
  selector: 'input[appCapitalizeFirst]',
  host: { '(blur)': 'fix()' },
})
export class CapitalizeFirstDirective {
  private readonly control = inject(NgControl, { self: true });

  protected fix(): void {
    const value: unknown = this.control.value;
    if (typeof value !== 'string') return;
    const fixed = capitalizeFirst(value.trim());
    if (fixed !== value) this.control.control?.setValue(fixed);
  }
}
