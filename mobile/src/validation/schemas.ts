import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

export const registerSchema = z.object({
  full_name: z.string().min(2, 'Full name must be at least 2 characters'),
  email: z.string().email('Enter a valid email address'),
  home_city: z.string().min(2, 'Enter your city'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  dpdp_consent: z.literal(true, {
    errorMap: () => ({ message: 'Consent is required under the privacy policy' }),
  }),
});

export const trustedContactSchema = z.object({
  name: z.string().min(2, 'Contact name is required'),
  phone_number: z.string().min(7, 'Valid phone number required'),
  relationship: z.string().min(2, 'Relationship is required'),
  email: z.string().email('Enter a valid email').optional().or(z.literal('')),
});

export const hazardReportSchema = z.object({
  category: z.string().min(2),
  severity: z.enum(['low', 'medium', 'high']),
  description: z.string().min(5, 'Describe the hazard in at least 5 characters'),
});
