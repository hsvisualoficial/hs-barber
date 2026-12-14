import { describe, expect, it } from 'vitest';
import { ocultar } from './ocultar';

describe('ocultar', () => {
  it('esconde senhas e chaves, mesmo dentro de outros campos', () => {
    expect(
      ocultar({ email: 'a@b.com', password: 'x', currentPassword: 'y', dados: [{ apiKey: 'k', otp: '1' }] })
    ).toEqual({
      email: 'a@b.com',
      password: '[oculto]',
      currentPassword: '[oculto]',
      dados: [{ apiKey: '[oculto]', otp: '[oculto]' }],
    });
  });

  it('não mexe no que não é objeto', () => {
    expect(ocultar(undefined)).toBeUndefined();
    expect(ocultar('texto')).toBe('texto');
  });
});
