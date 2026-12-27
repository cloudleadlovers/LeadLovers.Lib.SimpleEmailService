import { z } from 'zod';
import { dataProvider, type DataProvider } from './db/dataProvider.js';
import { EmailConfigError, Messages } from './errors.js';

const ConfigSchema = z.object({
  DATABASE_URL: z.preprocess(
    (v) => (v === undefined ? '' : v),
    z.string().min(1, Messages.config.dbMissing()),
  ),
  REDIS_URL: z.preprocess(
    (v) => (v === undefined ? '' : v),
    z.string().min(1, Messages.config.redisMissing()),
  ),
});

// Com postgres a conexão é a POSTGRES_URL, conferida na importação da lib.
const PostgresConfigSchema = ConfigSchema.extend({
  DATABASE_URL: z.string().default(''),
});

export interface Config {
  DATABASE_URL: string;
  REDIS_URL: string;
}

let cached: Config | undefined;

export function loadConfig(provider: DataProvider = dataProvider): Config {
  if (cached) return cached;
  const schema = provider === 'postgres' ? PostgresConfigSchema : ConfigSchema;
  const result = schema.safeParse(process.env);
  if (!result.success) {
    const first = result.error.issues[0];
    throw new EmailConfigError(first?.message ?? 'invalid configuration');
  }
  cached = result.data;
  return cached;
}

export function resetConfigForTests(): void {
  cached = undefined;
}
