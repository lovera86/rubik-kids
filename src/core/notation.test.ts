import { describe, expect, it } from 'vitest';
import { learnPhrase, notation, notationName } from './notation';

describe('nivel 3: notación', () => {
  it('las letras siguen la notación estándar (sentido horario mirando la cara)', () => {
    // Con la cara F delante y U arriba: R sube la columna derecha, U lleva la fila de arriba a la izquierda,
    // L baja la columna izquierda, D lleva la fila de abajo a la derecha, F gira como las agujas del reloj.
    expect(learnPhrase('R', 'cw', false, true)).toContain('columna de la derecha hacia arriba');
    expect(learnPhrase('U', 'cw', false, true)).toContain('fila de arriba hacia la izquierda');
    expect(learnPhrase('L', 'cw', false, true)).toContain('columna de la izquierda hacia abajo');
    expect(learnPhrase('D', 'cw', false, true)).toContain('fila de abajo hacia la derecha');
    expect(learnPhrase('F', 'cw', false, true)).toContain('delantera hacia la derecha');
    expect(learnPhrase('B', 'cw', false, true)).toContain('arriba va hacia la izquierda');
  });
  it('la prima es el giro al revés', () => {
    expect(notation('R', 'ccw')).toBe('R′');
    expect(notationName('R', 'ccw')).toBe('derecha al revés');
    expect(learnPhrase('R', 'ccw', false, false)).toBe('Erre prima.');
    expect(learnPhrase('U', 'cw', true, false)).toBe('¡Otra vez igual! U.');
  });
});
