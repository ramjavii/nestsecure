import { describe, expect, it } from 'vitest';
import { isAdmin } from '@/hooks/use-users';

describe('isAdmin', () => {
  it('allows admins and superusers only', () => {
    expect(isAdmin({ role: 'admin' })).toBe(true);
    expect(isAdmin({ role: 'viewer', is_superuser: true })).toBe(true);
    expect(isAdmin({ role: 'operator' })).toBe(false);
    expect(isAdmin(null)).toBe(false);
  });
});
