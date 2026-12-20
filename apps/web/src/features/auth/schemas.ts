import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().email('Please enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

export type LoginFormData = z.infer<typeof loginSchema>;
export type LoginFormValues = LoginFormData;

export const signupSchema = z
  .object({
    name: z.string().min(2, 'Full name must be at least 2 characters'),
    email: z.string().email('Please enter a valid email address'),
    password: z.string().min(8, 'Password must be at least 8 characters long'),
    confirmPassword: z.string().min(1, 'Please confirm your password'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export type SignupFormData = z.infer<typeof signupSchema>;
export type SignupFormValues = SignupFormData;

export const onboardingSchema = z.object({
  storeName: z.string().min(2, 'Pharmacy / Store name must be at least 2 characters'),
  address: z.string().optional(),
  currency: z.string().regex(/^[A-Z]{3}$/, 'Please select a store currency'),
});

export type OnboardingFormData = z.infer<typeof onboardingSchema>;
