import { afterEach, beforeEach, expect, test } from 'bun:test';
import { fakePrisma } from '../fakes/fakePrisma.js';
import { resetConfigForTests } from '../../src/config.js';

// Import dinâmico: os módulos sob teste só podem carregar depois dos mocks.
const { getPostgresPrisma } = await import('../../src/db/postgres/prisma.js');
const { getPrisma, resetPrismaForTests } = await import('../../src/db/prisma.js');
const { email } = await import('../../src/email.js');

const names = ['DATABASE_URL', 'REDIS_URL', 'POSTGRES_URL'] as const;
const saved = names.map((name) => [name, process.env[name]] as const);

beforeEach(() => {
  fakePrisma.reset();
  resetConfigForTests();
  resetPrismaForTests();
  process.env.DATABASE_URL = 'sqlserver://127.0.0.1:1433;database=x';
  process.env.REDIS_URL = 'redis://127.0.0.1:6379';
  process.env.POSTGRES_URL = 'postgres://u:x@127.0.0.1:6432/leadlovers';
});

afterEach(() => {
  resetConfigForTests();
  for (const [name, value] of saved) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
});

test.each([
  ['SQL Server', getPrisma],
  ['Postgres', getPostgresPrisma],
])('disconnect fecha o cliente %s', async (_name, open) => {
  open();
  await email.disconnect();
  await email.disconnect();

  expect(fakePrisma.disconnects).toBe(1);
});
