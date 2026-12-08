import { z } from 'zod';

/**
 * Web env schema. Two parts:
 *   - `clientEnv`: NEXT_PUBLIC_* values exposed to the browser. Validated at
 *     module import on the client.
 *   - `serverEnv`: server-only values, validated lazily on first server use
 *     so client bundles don't trip the schema.
 *
 * Mirrors the api's pattern: validate once, never read `process.env` directly
 * in feature code.
 */

const ClientEnvSchema = z.object({
  NEXT_PUBLIC_API_URL: z
    .string()
    .default('/api')
    .refine(
      (v) => v.startsWith('/') || z.string().url().safeParse(v).success,
      'Must be a valid URL or a relative path starting with /',
    ),
  NEXT_PUBLIC_SOCKET_URL: z.string().url().optional(),
  NEXT_PUBLIC_WEB_URL: z.string().url(),
});

const ServerEnvSchema = z.object({
  API_INTERNAL_URL: z.string().url(),
  COOKIE_ACCESS_NAME: z.string().min(1).default('auction_at'),
});

const parseOrThrow = <S extends z.ZodTypeAny>(
  schema: S,
  source: Record<string, unknown>,
  label: string,
): z.output<S> => {
  const result = schema.safeParse(source);
  if (!result.success) {
    const issues = result.error.issues
      .map((i) => `  - ${i.path.join('.') || '<root>'}: ${i.message}`)
      .join('\n');
    throw new Error(`Invalid ${label} environment:\n${issues}`);
  }
  return result.data as z.output<S>;
};

export const clientEnv = parseOrThrow(
  ClientEnvSchema,
  {
    NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL || '/api',
    NEXT_PUBLIC_SOCKET_URL: process.env.NEXT_PUBLIC_SOCKET_URL || undefined,
    NEXT_PUBLIC_WEB_URL: process.env.NEXT_PUBLIC_WEB_URL,
  },
  'client',
);

let _serverEnv: z.output<typeof ServerEnvSchema> | null = null;

/** Server-only — calling this from a client component throws at runtime. */
export const getServerEnv = (): z.output<typeof ServerEnvSchema> => {
  if (typeof window !== 'undefined') {
    throw new Error('getServerEnv() called in the browser');
  }
  if (!_serverEnv) {
    _serverEnv = parseOrThrow(
      ServerEnvSchema,
      {
        API_INTERNAL_URL: process.env.API_INTERNAL_URL,
        COOKIE_ACCESS_NAME: process.env.COOKIE_ACCESS_NAME || 'auction_at',
      },
      'server',
    );
  }
  return _serverEnv;
};
