import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { fakePrisma } from '../../../fakes/fakePrisma.js';

// Import dinâmico: os módulos sob teste só podem carregar depois dos mocks.
const { disconnectPostgresPrisma } = await import('../../../../src/db/postgres/prisma.js');
const { PostgresEmailSequenceRepository } = await import(
  '../../../../src/db/postgres/postgres-email-sequence-repository.js'
);

const saved = process.env.POSTGRES_URL;
const email = { projectId: 7, to: 'a@b.com', subject: 'assunto', message: '<p>oi</p>' };

beforeEach(async () => {
  await disconnectPostgresPrisma();
  fakePrisma.reset();
  process.env.POSTGRES_URL = 'postgres://u:x@127.0.0.1:6432/leadlovers';
});

afterEach(async () => {
  await disconnectPostgresPrisma();
  if (saved === undefined) delete process.env.POSTGRES_URL;
  else process.env.POSTGRES_URL = saved;
});

describe('PostgresEmailSequenceRepository', () => {
  test('insere na fila com o relógio do banco e devolve id e data', async () => {
    const createdAt = new Date('2026-01-02T03:04:05Z');
    fakePrisma.rows = [{ EmailCodi: 42n, EmailDataCada: createdAt }];

    const result = await new PostgresEmailSequenceRepository().enqueue(email);

    expect(result).toEqual({ id: 42n, createdAt });
    expect(fakePrisma.queries).toEqual([
      {
        sql:
          'INSERT INTO dinfo."EmailSequence" ("ProjCodi", "EmailPara", "EmailAssunto", "EmailMsg", "EmailDataCada", "EmailDataEnviar", "StatCodi", "EmailHtml", "EmailTentativas", "EmailPrioridade", "EmailTipoEnvi") ' +
          "VALUES (?, ?, ?, ?, (statement_timestamp() AT TIME ZONE 'America/Sao_Paulo'), (statement_timestamp() AT TIME ZONE 'America/Sao_Paulo'), 1, true, 0, -1, 1) " +
          'RETURNING "EmailCodi", "EmailDataCada"',
        values: [7, 'a@b.com', 'assunto', '<p>oi</p>'],
      },
    ]);
  });

  test('tira o caractere nulo, que o Postgres não aceita', async () => {
    fakePrisma.rows = [{ EmailCodi: 1n, EmailDataCada: new Date() }];

    await new PostgresEmailSequenceRepository().enqueue({
      ...email,
      subject: 'a\0b\0',
      message: '\0oi',
    });

    expect(fakePrisma.queries[0]?.values).toEqual([7, 'a@b.com', 'ab', 'oi']);
  });

  test.each([
    ['no fim', 'ação \ud83d', 'ação \ufffd'],
    ['no meio', 'a \ud83d... b', 'a \ufffd... b'],
    ['metade baixa no começo', '\ude00 a', '\ufffd a'],
    ['emoji separado só pelo nulo volta inteiro', '\ud83d\0\ude00', '\u{1F600}'],
    ['emoji inteiro', '\u{1F600}', '\u{1F600}'],
  ])('metade de emoji sai da lib já trocada: %s', async (_, sent, stored) => {
    fakePrisma.rows = [{ EmailCodi: 1n, EmailDataCada: new Date() }];

    await new PostgresEmailSequenceRepository().enqueue({ ...email, subject: sent, message: sent });

    expect(fakePrisma.queries[0]?.values).toEqual([7, 'a@b.com', stored, stored]);
  });

  test('sem linha no retorno, falha', async () => {
    await expect(new PostgresEmailSequenceRepository().enqueue(email)).rejects.toThrow(
      'insert returned no rows',
    );
  });

  test('propaga o mesmo erro, com o código que a lib conhece', async () => {
    const error = Object.assign(new Error('Raw query failed.'), {
      code: 'P2010',
      meta: { driverAdapterError: { cause: { kind: 'DatabaseNotReachable' } } },
    });
    fakePrisma.queryError = error;

    await expect(new PostgresEmailSequenceRepository().enqueue(email)).rejects.toBe(error);
    expect(error.code).toBe('P1001');
  });
});
