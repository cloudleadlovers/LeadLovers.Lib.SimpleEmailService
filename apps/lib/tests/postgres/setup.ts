// Importe antes de qualquer módulo da lib: aponta a aplicação para o Postgres local de teste.
import { SQL } from 'bun';
import { describe } from 'bun:test';

const { POSTGRES_TEST_URL = '', POSTGRES_TEST_ADMIN_URL = '' } = process.env;

for (const [name, value] of Object.entries({ POSTGRES_TEST_URL, POSTGRES_TEST_ADMIN_URL })) {
  if (value && !/^(localhost|127\.0\.0\.1)$/.test(new URL(value).hostname)) {
    throw new Error(`${name} só aceita localhost ou 127.0.0.1.`);
  }
}

const enabled = Boolean(POSTGRES_TEST_URL && POSTGRES_TEST_ADMIN_URL);

export const describePostgres = enabled ? describe : describe.skip;

delete process.env.DATABASE_URL;
delete process.env.DATA_PROVIDER;
if (enabled) {
  process.env.DATA_PROVIDER = 'postgres';
  process.env.POSTGRES_URL = POSTGRES_TEST_URL;
}

/** Conexão direta de superusuário, só para conferir o que ficou gravado e segurar trava. */
export function openAdmin(): SQL {
  return new SQL(POSTGRES_TEST_ADMIN_URL, { max: 1 });
}
