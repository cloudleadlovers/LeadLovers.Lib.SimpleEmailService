import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import { fakePrisma } from '../fakes/fakePrisma.js';
import { resetConfigForTests } from '../../src/config.js';

const cache = new Map<string, string>();

mock.module('redis', () => ({
  createClient: () => ({
    on: () => {},
    connect: async () => {},
    quit: async () => {},
    get: async (key: string) => cache.get(key) ?? null,
    set: async (key: string, value: string) => {
      cache.set(key, value);
      return 'OK';
    },
    incr: async () => 1,
    expire: async () => true,
  }),
}));

// Import dinâmico: os módulos sob teste só podem carregar depois dos mocks.
const { disconnectRedis } = await import('../../src/cache/redis.js');
const { resetPrismaForTests } = await import('../../src/db/prisma.js');
const { send } = await import('../../src/send.js');

const saved = { DATABASE_URL: process.env.DATABASE_URL, REDIS_URL: process.env.REDIS_URL };
const input = { projectId: 7, to: 'a@b.com', subject: 'assunto', message: 'oi' };

beforeEach(async () => {
  await disconnectRedis();
  cache.clear();
  fakePrisma.reset();
  resetConfigForTests();
  resetPrismaForTests();
  process.env.DATABASE_URL = 'sqlserver://127.0.0.1:1433;database=x';
  process.env.REDIS_URL = 'redis://127.0.0.1:6379';
});

afterEach(async () => {
  await disconnectRedis();
  resetConfigForTests();
  resetPrismaForTests();
  for (const [key, value] of Object.entries(saved)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

describe('send com a camada de dados', () => {
  test('devolve id e data gravados pelo repositório e guarda no cache', async () => {
    const createdAt = new Date('2026-01-02T03:04:05Z');
    fakePrisma.rows = [{ EmailCodi: 42n, EmailDataCada: createdAt }];

    expect(await send(input)).toEqual({ success: true, id: 42n, queuedAt: createdAt, deduplicated: false });
    expect(fakePrisma.queries[0]?.values).toEqual([7, 'a@b.com', 'assunto', 'oi']);
    expect(cache.size).toBe(1);
  });

  test('erro do banco continua virando persistence_error', async () => {
    fakePrisma.queryError = Object.assign(new Error('x'), { code: 'P1008' });

    expect(await send(input)).toEqual({
      success: false,
      code: 'persistence_error',
      error: 'database operation timed out',
    });
    expect(cache.size).toBe(0);
  });

  test('retorno vazio continua virando persistence_error', async () => {
    expect(await send(input)).toEqual({
      success: false,
      code: 'persistence_error',
      error: 'insert returned no rows',
    });
  });
});
