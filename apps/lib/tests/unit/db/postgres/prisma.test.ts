import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { fakePrisma } from '../../../fakes/fakePrisma.js';
import { EmailConfigError } from '../../../../src/errors.js';

// Import dinâmico: os módulos sob teste só podem carregar depois dos mocks.
const { checkPostgresAtBoot, disconnectPostgresPrisma, getPostgresPrisma } = await import(
  '../../../../src/db/postgres/prisma.js'
);

const saved = process.env.POSTGRES_URL;
const url = 'postgres://u:x@127.0.0.1:6432/leadlovers';

beforeEach(async () => {
  await disconnectPostgresPrisma();
  fakePrisma.reset();
  process.env.POSTGRES_URL = url;
});

afterEach(async () => {
  await disconnectPostgresPrisma();
  if (saved === undefined) delete process.env.POSTGRES_URL;
  else process.env.POSTGRES_URL = saved;
});

describe('conexão Postgres', () => {
  test('cria um cliente só, com a POSTGRES_URL e os limites de hoje', () => {
    const client = getPostgresPrisma();

    expect(getPostgresPrisma()).toBe(client);
    expect(fakePrisma.postgresClients).toBe(1);
    expect(fakePrisma.postgresConfigs).toEqual([
      { connectionString: url, max: 10, connectionTimeoutMillis: 30_000, query_timeout: 15_000 },
    ]);
    expect(fakePrisma.clients).toBe(0);
    expect(fakePrisma.adapterUrls).toEqual([]);
  });

  test.each([undefined, ''])('sem POSTGRES_URL (%p), falha citando a variável', (value) => {
    if (value === undefined) delete process.env.POSTGRES_URL;
    else process.env.POSTGRES_URL = value;

    expect(() => getPostgresPrisma()).toThrow(EmailConfigError);
    expect(() => getPostgresPrisma()).toThrow(
      'missing required env var POSTGRES_URL (DATA_PROVIDER=postgres)',
    );
    expect(fakePrisma.postgresClients).toBe(0);
  });

  test.each(['segredo', 'sqlserver://h;password=segredo', 'postgres://u:segredo@h:porta/b', '$(POSTGRES_URL)'])(
    'URL inválida (%#) não mostra o valor',
    (value) => {
      process.env.POSTGRES_URL = value;

      expect(() => getPostgresPrisma()).toThrow(
        new EmailConfigError('invalid POSTGRES_URL: not a postgres:// URL'),
      );
    },
  );

  test('aceita postgresql://', () => {
    process.env.POSTGRES_URL = 'postgresql://u:x@h/b';

    expect(() => getPostgresPrisma()).not.toThrow();
  });

  test('disconnect fecha o cliente e o próximo uso cria outro', async () => {
    const client = getPostgresPrisma();
    await disconnectPostgresPrisma();

    expect(fakePrisma.disconnects).toBe(1);
    expect(getPostgresPrisma()).not.toBe(client);
  });

  test('disconnect sem cliente não faz nada', async () => {
    await disconnectPostgresPrisma();

    expect(fakePrisma.disconnects).toBe(0);
  });
});

describe('conferência no boot', () => {
  test('sem a flag, não olha a POSTGRES_URL nem cria cliente', () => {
    delete process.env.POSTGRES_URL;

    checkPostgresAtBoot();
    expect(fakePrisma.postgresClients).toBe(0);
  });

  test('com postgres, cria o cliente', () => {
    checkPostgresAtBoot('postgres');

    expect(fakePrisma.postgresClients).toBe(1);
  });

  test('com postgres e sem POSTGRES_URL, falha', () => {
    delete process.env.POSTGRES_URL;

    expect(() => checkPostgresAtBoot('postgres')).toThrow('missing required env var POSTGRES_URL');
  });
});
