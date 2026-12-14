import { describe, expect, it } from 'vitest';
import { isStaff, staffMayCall } from './staff';

describe('o que o colaborador pode chamar', () => {
  it('só o dono e o administrador ficam fora da trava', () => {
    expect(isStaff('OWNER')).toBe(false);
    expect(isStaff('ADMIN')).toBe(false);
    expect(isStaff('PROFESSIONAL')).toBe(true);
    expect(isStaff('RECEPTIONIST')).toBe(true);
    expect(isStaff(undefined)).toBe(true);
  });

  it.each([
    ['GET', '/api/auth/me'],
    ['POST', '/api/auth/change-password'],
    ['GET', '/api/agenda?date=2026-12-14'],
    ['GET', '/api/agenda/free?date=2026-12-14'],
    ['POST', '/api/agenda/appointments'],
    ['PUT', '/api/agenda/appointments/abc123'],
    ['POST', '/api/agenda/appointments/abc123/status'],
    ['GET', '/api/clients?search=ana'],
    ['GET', '/api/clients/abc123'],
    ['POST', '/api/clients'],
    ['GET', '/api/analytics/me?from=2026-12-01&to=2026-12-14'],
  ])('libera %s %s', (m, url) => expect(staffMayCall(m, url)).toBe(true));

  it.each([
    ['GET', '/api/team'],
    ['POST', '/api/team/abc123/access'],
    ['GET', '/api/services'],
    ['GET', '/api/business/profile'],
    ['GET', '/api/analytics/overview'],
    ['GET', '/api/analytics/reports/revenue'],
    ['GET', '/api/clients/summary'],
    ['GET', '/api/clients/SUMMARY/'],
    ['GET', '/api/clients/birthdays'],
    ['PUT', '/api/clients/abc123'],
    ['DELETE', '/api/clients/abc123'],
    ['PUT', '/api/agenda/hours'],
    ['POST', '/api/agenda/blocks'],
    ['DELETE', '/api/agenda/blocks/abc123'],
    ['GET', '/api/agenda/appointments/../../team'],
    ['GET', '/api/finance'],
  ])('nega %s %s', (m, url) => expect(staffMayCall(m, url)).toBe(false));
});
