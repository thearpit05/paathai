import { describe, expect, test } from '@jest/globals';
import { loginSchema, registerSchema, trustedContactSchema, hazardReportSchema } from '../src/validation/schemas';

describe('PAATHAI Mobile Validation Schemas', () => {
  test('loginSchema validates email and password', () => {
    expect(loginSchema.safeParse({ email: 'a@b.in', password: 'secret' }).success).toBe(true);
    expect(loginSchema.safeParse({ email: 'invalid', password: '' }).success).toBe(false);
  });

  test('registerSchema enforces password length and DPDP consent', () => {
    expect(
      registerSchema.safeParse({
        full_name: 'Priya Nair',
        email: 'priya@paathai.in',
        home_city: 'Bengaluru',
        password: 'Password123',
        dpdp_consent: true,
      }).success
    ).toBe(true);

    expect(
      registerSchema.safeParse({
        full_name: 'Priya Nair',
        email: 'priya@paathai.in',
        home_city: 'Bengaluru',
        password: 'short',
        dpdp_consent: false,
      }).success
    ).toBe(false);
  });

  test('trustedContactSchema validates phone and relationship', () => {
    expect(
      trustedContactSchema.safeParse({
        name: 'Meera',
        phone_number: '+919876543210',
        relationship: 'Sister',
      }).success
    ).toBe(true);
  });

  test('hazardReportSchema enforces minimum description', () => {
    expect(
      hazardReportSchema.safeParse({
        category: 'pothole',
        severity: 'high',
        description: 'Deep pothole near metro pillar',
      }).success
    ).toBe(true);
    expect(
      hazardReportSchema.safeParse({
        category: 'pothole',
        severity: 'high',
        description: 'bad',
      }).success
    ).toBe(false);
  });
});
