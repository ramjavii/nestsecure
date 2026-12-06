import { describe, expect, it } from 'vitest';
import { extractErrorMessage } from '@/lib/api';

describe('extractErrorMessage', () => {
  it('reads FastAPI {detail}', () => {
    expect(extractErrorMessage({ detail: 'No encontrado' })).toBe('No encontrado');
  });

  it('prefers the first validation error of the NestSecure envelope', () => {
    const body = {
      error: {
        code: 'VAL_2002',
        message: 'Error de validación',
        details: { validation_errors: [{ field: 'email', message: 'inválido' }] },
      },
    };
    expect(extractErrorMessage(body)).toBe('email: inválido');
  });

  it('falls back to the envelope message', () => {
    expect(extractErrorMessage({ error: { message: 'Error interno' } })).toBe('Error interno');
  });

  it('returns undefined for non-objects', () => {
    expect(extractErrorMessage(null)).toBeUndefined();
    expect(extractErrorMessage('oops')).toBeUndefined();
  });
});
