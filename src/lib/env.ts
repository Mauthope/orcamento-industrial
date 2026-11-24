import { z } from "zod";

const envSchema = z.object({
  SUPABASE_URL: z.string().url("SUPABASE_URL inválida"),
  SUPABASE_PUBLISHABLE_KEY: z.string().min(10, "SUPABASE_PUBLISHABLE_KEY ausente"),
  SUPABASE_SECRET_KEY: z.string().min(10).optional(),
  APP_DB_SECRET: z.string().min(32, "APP_DB_SECRET deve ter ao menos 32 caracteres"),
  SESSION_SECRET: z.string().min(32, "SESSION_SECRET deve ter ao menos 32 caracteres"),
});

export type ServerEnv = z.infer<typeof envSchema>;

let cachedEnv: ServerEnv | null = null;

export function getServerEnv(): ServerEnv {
  if (cachedEnv) return cachedEnv;

  const parsed = envSchema.safeParse({
    SUPABASE_URL: process.env.SUPABASE_URL?.trim(),
    SUPABASE_PUBLISHABLE_KEY:
      process.env.SUPABASE_PUBLISHABLE_KEY?.trim() ||
      process.env.SUPABASE_ANON_KEY?.trim(),
    SUPABASE_SECRET_KEY:
      process.env.SUPABASE_SECRET_KEY?.trim() ||
      process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
      undefined,
    APP_DB_SECRET: process.env.APP_DB_SECRET?.trim(),
    SESSION_SECRET: process.env.SESSION_SECRET?.trim(),
  });

  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Configuração de ambiente inválida: ${details}`);
  }

  cachedEnv = parsed.data;
  return cachedEnv;
}
