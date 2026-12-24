import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { fakePrisma } from '../../fakes/fakePrisma.js';
import { resetConfigForTests } from '../../../src/config.js';
import { EmailConfigError } from '../../../src/errors.js';

// Import dinâmico: os módulos sob teste só podem carregar depois dos mocks.
const { disconnectPrisma, getPrisma, resetPrismaForTests } = await import('../../../src/db/prisma.js');

const saved = { DATABASE_URL: process.env.DATABASE_URL, REDIS_URL: process.env.REDIS_URL };

beforeEach(() => {
  fakePrisma.reset();
  resetConfigForTests();
  resetPrismaForTests();
  process.env.DATABASE_URL = 'sqlserver://127.0.0.1:1433;database=x';
  process.env.REDIS_URL = 'redis://127.0.0.1:6379';
});

afterEach(() => {
  resetConfigForTests();
  resetPrismaForTests();
  for (const [key, value] of Object.entries(saved)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

describe('conexão', () => {
  test('cria um cliente só, com a DATABASE_URL', () => {
    const client = getPrisma();

    expect(getPrisma()).toBe(client);
    expect(fakePrisma.clients).toBe(1);
    expect(fakePrisma.adapterUrls).toEqual(['sqlserver://127.0.0.1:1433;database=x']);
  });

  test.each([new Error('url ruim'), 'url ruim'])('falha do adapter %p vira EmailConfigError', (error) => {
    fakePrisma.adapterError = error;

    expect(() => getPrisma()).toThrow(EmailConfigError);
    expect(() => getPrisma()).toThrow('invalid DATABASE_URL: url ruim');
    expect(fakePrisma.clients).toBe(0);
  });

  test('disconnect fecha o cliente e o próximo uso cria outro', async () => {
    const client = getPrisma();
    await disconnectPrisma();

    expect(fakePrisma.disconnects).toBe(1);
    expect(getPrisma()).not.toBe(client);
  });

  test('disconnect sem cliente não faz nada', async () => {
    await disconnectPrisma();

    expect(fakePrisma.disconnects).toBe(0);
  });
});
