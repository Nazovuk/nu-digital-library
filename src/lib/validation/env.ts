import { z } from 'zod';

export const publicEnvSchema = z.object({
  NEXT_PUBLIC_APP_URL: z
    .string()
    .url()
    .default('http://localhost:3000'),
  NEXT_PUBLIC_SUPABASE_URL: z
    .string()
    .url()
    .or(z.string().min(1))
    .default('http://127.0.0.1:54321'),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z
    .string()
    .min(1)
    .default('placeholder-anon-key'),
});

export const serverEnvSchema = publicEnvSchema.extend({
  SUPABASE_SERVICE_ROLE_KEY: z
    .string()
    .optional(),
  GOOGLE_BOOKS_API_KEY: z
    .string()
    .optional(),
  OPEN_LIBRARY_CONTACT_EMAIL: z
    .string()
    .optional(),
  ISBNDB_API_KEY: z
    .string()
    .optional(),
  PROVIDER_ENCRYPTION_KEY: z
    .string()
    .optional(),
  PROVIDER_ENCRYPTION_KEY_VERSION: z
    .string()
    .optional(),
  AI_PROVIDER: z
    .enum(['gemini', 'openai'])
    .optional(),
  AI_API_KEY: z
    .string()
    .optional(),
  AI_MODEL: z
    .string()
    .optional(),
});

export type PublicEnv = z.infer<typeof publicEnvSchema>;
export type ServerEnv = z.infer<typeof serverEnvSchema>;

export function getPublicEnv(): PublicEnv {
  const result = publicEnvSchema.safeParse({
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  });

  if (!result.success) {
    console.error('Invalid public environment variables:', result.error.format());
    throw new Error('Invalid public environment configuration');
  }

  return result.data;
}

export function getServerEnv(): ServerEnv {
  if (typeof window !== 'undefined') {
    throw new Error('getServerEnv cannot be executed on the client side');
  }

  const result = serverEnvSchema.safeParse({
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    GOOGLE_BOOKS_API_KEY: process.env.GOOGLE_BOOKS_API_KEY,
    OPEN_LIBRARY_CONTACT_EMAIL: process.env.OPEN_LIBRARY_CONTACT_EMAIL,
    ISBNDB_API_KEY: process.env.ISBNDB_API_KEY,
    PROVIDER_ENCRYPTION_KEY: process.env.PROVIDER_ENCRYPTION_KEY,
    PROVIDER_ENCRYPTION_KEY_VERSION: process.env.PROVIDER_ENCRYPTION_KEY_VERSION,
    AI_PROVIDER: process.env.AI_PROVIDER,
    AI_API_KEY: process.env.AI_API_KEY,
    AI_MODEL: process.env.AI_MODEL,
  });

  if (!result.success) {
    console.error('Invalid server environment variables:', result.error.format());
    throw new Error('Invalid server environment configuration');
  }

  return result.data;
}
