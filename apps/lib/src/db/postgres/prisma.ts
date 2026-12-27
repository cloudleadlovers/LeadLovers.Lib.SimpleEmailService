import { createRequire } from 'node:module';
import type { PrismaClient } from '../../generated/prisma-postgres/index.js';
import { EmailConfigError, Messages } from '../../errors.js';
import { dataProvider, type DataProvider } from '../dataProvider.js';

// Os padrões do mssql, que valem hoje quando a DATABASE_URL não define outros. No pg, connectionTimeoutMillis vale para
// abrir conexão (15 s no mssql) e para esperar uma livre no pool (30 s no mssql): fica o maior, que preserva o envio.
const POOL = {
  max: 10,
  connectionTimeoutMillis: 30_000,
  query_timeout: 15_000,
};

type AdapterModule = typeof import('@prisma/adapter-pg');
type ClientModule = typeof import('../../generated/prisma-postgres/index.js');

let client: PrismaClient | undefined;

export function getPostgresPrisma(): PrismaClient {
  if (client) return client;
  const connectionString = readPostgresUrl();

  // Carga sob demanda e síncrona: um await no topo do módulo mudaria a importação da lib para todos.
  const require = createRequire(import.meta.url);
  const { PrismaPg } = require('@prisma/adapter-pg') as AdapterModule;
  const postgres = require('../../generated/prisma-postgres/index.js') as ClientModule;

  client = new postgres.PrismaClient({
    adapter: new PrismaPg({ connectionString, ...POOL }),
  });
  return client;
}

// Falta de conexão ou do adapter derruba o boot, e não o primeiro envio. Não abre conexão.
export function checkPostgresAtBoot(provider: DataProvider = dataProvider): void {
  if (provider === 'postgres') getPostgresPrisma();
}

export async function disconnectPostgresPrisma(): Promise<void> {
  const current = client;
  client = undefined;
  await current?.$disconnect();
}

function readPostgresUrl(): string {
  const value = process.env.POSTGRES_URL;
  if (!value) throw new EmailConfigError(Messages.config.postgresMissing());
  // A mensagem não leva o valor: ele tem a senha.
  if (!/^postgres(ql)?:\/\//.test(value) || !URL.canParse(value)) {
    throw new EmailConfigError(Messages.config.postgresInvalid());
  }
  return value;
}
