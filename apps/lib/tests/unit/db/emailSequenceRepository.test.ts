import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { fakePrisma } from '../../fakes/fakePrisma.js';
import { resetConfigForTests } from '../../../src/config.js';

// Import dinâmico: os módulos sob teste só podem carregar depois dos mocks.
const { resetPrismaForTests } = await import('../../../src/db/prisma.js');
const { emailSequenceRepository } = await import('../../../src/db/repositories.js');
const { SqlServerEmailSequenceRepository } = await import('../../../src/db/sqlserver-email-sequence-repository.js');

const saved = { DATABASE_URL: process.env.DATABASE_URL, REDIS_URL: process.env.REDIS_URL };
const email = { projectId: 7, to: 'a@b.com', subject: 'assunto', message: '<p>oi</p>' };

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

describe('EmailSequenceRepository', () => {
  test('a composição entrega a implementação SQL Server', () => {
    expect(emailSequenceRepository()).toBeInstanceOf(SqlServerEmailSequenceRepository);
  });

  test('insere na fila com o relógio do banco e devolve id e data', async () => {
    const createdAt = new Date('2026-01-02T03:04:05Z');
    fakePrisma.rows = [{ EmailCodi: 42n, EmailDataCada: createdAt }];

    const result = await emailSequenceRepository().enqueue(email);

    expect(result).toEqual({ id: 42n, createdAt });
    expect(fakePrisma.queries).toEqual([
      {
        sql:
          'INSERT INTO dinfo..EmailSequence (ProjCodi, EmailPara, EmailAssunto, EmailMsg, EmailDataCada, EmailDataEnviar, StatCodi, EmailHtml, EmailTentativas, EmailPrioridade, EmailTipoEnvi) ' +
          'OUTPUT INSERTED.EmailCodi, INSERTED.EmailDataCada ' +
          'VALUES (?, ?, ?, ?, GETDATE(), GETDATE(), 1, 1, 0, -1, 1)',
        values: [7, 'a@b.com', 'assunto', '<p>oi</p>'],
      },
    ]);
  });

  test('sem linha no retorno, falha', async () => {
    await expect(emailSequenceRepository().enqueue(email)).rejects.toThrow('insert returned no rows');
  });

  test('propaga o erro do banco sem trocar o objeto', async () => {
    const error = Object.assign(new Error('timeout'), { code: 'P1008' });
    fakePrisma.queryError = error;

    await expect(emailSequenceRepository().enqueue(email)).rejects.toBe(error);
  });
});
