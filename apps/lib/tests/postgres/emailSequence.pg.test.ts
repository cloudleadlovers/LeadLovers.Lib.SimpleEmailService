import { describePostgres, openAdmin } from './setup.js';
import type { SQL } from 'bun';
import { afterAll, afterEach, beforeAll, expect, mock, test } from 'bun:test';

const cache = new Map<string, string>();

mock.module('redis', () => ({
  createClient: () => ({
    on: () => {},
    connect: async () => {},
    quit: async () => {},
    get: async (key: string) => cache.get(key) ?? null,
    set: async (key: string, value: string) => cache.set(key, value) && 'OK',
    incr: async () => 1,
    expire: async () => true,
  }),
}));

const TEST_URL = process.env.POSTGRES_URL;
const base = { projectId: 7, to: 'Maria@Exemplo.com', subject: 'Olá', message: '<p>Ação</p>' };

type Row = Record<string, unknown>;

describePostgres('EmailSequence no Postgres', () => {
  let admin: SQL;
  let email: typeof import('../../src/index.js').email;
  let repository: typeof import('../../src/db/repositories.js').emailSequenceRepository;

  beforeAll(async () => {
    process.env.REDIS_URL = 'redis://127.0.0.1:1';
    ({ email } = await import('../../src/index.js'));
    ({ emailSequenceRepository: repository } = await import('../../src/db/repositories.js'));
    admin = openAdmin();
  }, 60_000);

  afterEach(async () => {
    await email.disconnect();
    process.env.POSTGRES_URL = TEST_URL;
    cache.clear();
    await admin`DELETE FROM dinfo."EmailSequence"`;
  });

  afterAll(() => admin.end());

  const find = async (id: bigint): Promise<Row | undefined> => {
    const rows: Row[] = await admin`
      SELECT "ProjCodi", "EmailPara", "EmailAssunto", "EmailMsg", "StatCodi", "EmailHtml",
             "EmailTentativas", "EmailPrioridade", "EmailTipoEnvi", "TypeSender", "LeadCodi",
             "EmailDataEnvio", "EmailDataEnviar" = "EmailDataCada" AS "mesmaData",
             length("EmailNewID") AS "tamanhoNewId",
             to_char("EmailDataCada", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "cadastro",
             abs(extract(epoch FROM "EmailDataCada" - (now() AT TIME ZONE 'America/Sao_Paulo'))) < 60 AS "horaDeBrasilia"
      FROM dinfo."EmailSequence" WHERE "EmailCodi" = ${id.toString()}::bigint`;
    return rows[0];
  };
  const count = async (): Promise<number> => {
    const [row] = await admin`SELECT count(*)::int AS "n" FROM dinfo."EmailSequence"`;
    return row.n;
  };

  test('grava a linha da fila com a hora de Brasília e devolve o que gravou', async () => {
    const result = await repository().enqueue(base);
    const row = await find(result.id);

    expect(typeof result.id).toBe('bigint');
    expect(row).toEqual({
      ProjCodi: 7,
      EmailPara: 'Maria@Exemplo.com',
      EmailAssunto: 'Olá',
      EmailMsg: '<p>Ação</p>',
      StatCodi: 1,
      EmailHtml: true,
      EmailTentativas: 0,
      EmailPrioridade: -1,
      EmailTipoEnvi: 1,
      TypeSender: 0,
      LeadCodi: null,
      EmailDataEnvio: null,
      mesmaData: true,
      tamanhoNewId: 36,
      cadastro: result.createdAt.toISOString(),
      horaDeBrasilia: true,
    });
  });

  test('assunto e destinatário no limite de 510, corpo grande e emoji', async () => {
    const subject = '\u{1F600}'.repeat(255);
    const to = `${'a'.repeat(498)}@exemplo.com`;
    const message = 'ç'.repeat(1024 * 1024);
    const { id } = await repository().enqueue({ ...base, to, subject, message });

    expect(await find(id)).toMatchObject({ EmailPara: to, EmailAssunto: subject, EmailMsg: message });
  });

  test('caractere nulo sai do assunto e do corpo', async () => {
    const { id } = await repository().enqueue({ ...base, subject: 'a\0b', message: '\0ção\0' });

    expect(await find(id)).toMatchObject({ EmailAssunto: 'ab', EmailMsg: 'ção' });
  });

  // Rode também na imagem do gateway: o Bun 1.3 mede errado o tamanho de texto com metade de emoji.
  test.each([
    ['metade alta no fim', 'cortado ação \ud83d', 'cortado ação \ufffd'],
    ['metade alta no meio', 'prévia ção \ud83d... leia mais', 'prévia ção \ufffd... leia mais'],
    ['metade baixa no começo', '\ude00 olá', '\ufffd olá'],
    ['várias metades', '\ud83d a \ud83d\ud83d b \ude00', '\ufffd a \ufffd\ufffd b \ufffd'],
    ['só ASCII em volta', 'oi \ud83d tchau', 'oi \ufffd tchau'],
    ['nulo entre as metades', 'x \ud83d\0\ude00 y', 'x \u{1F600} y'],
    ['emoji inteiro fica igual', 'a \u{1F600} b', 'a \u{1F600} b'],
  ])('metade de emoji no assunto e no corpo: %s', async (_, sent, stored) => {
    const { id } = await repository().enqueue({ ...base, subject: sent, message: sent });

    expect(await find(id)).toMatchObject({ EmailAssunto: stored, EmailMsg: stored });
  });

  test('email.send com metade de emoji responde sucesso e grava o corpo inteiro', async () => {
    const result = await email.send({ ...base, subject: 'oi \ud83d', message: 'ção \ud83d... fim' });

    expect(result).toMatchObject({ success: true, deduplicated: false });
    expect(await find((result as { id: bigint }).id)).toMatchObject({
      EmailAssunto: 'oi \ufffd',
      EmailMsg: 'ção \ufffd... fim',
    });
  });

  test('60 envios em paralelo pelo pooler', async () => {
    const results = await Promise.all(
      Array.from({ length: 60 }, (_, i) => repository().enqueue({ ...base, subject: `n${i}` })),
    );

    expect(new Set(results.map((x) => x.id)).size).toBe(60);
    expect(await count()).toBe(60);
  });

  test('email.send grava uma vez e a repetição vem do cache', async () => {
    const first = await email.send(base);
    const second = await email.send(base);

    expect(first).toMatchObject({ success: true, deduplicated: false });
    expect(second).toEqual({ ...first, deduplicated: true } as typeof second);
    expect(await count()).toBe(1);
  });

  test('projeto fora do int é recusado sem gravar', async () => {
    const result = await email.send({ ...base, projectId: 2 ** 31 });

    expect(result).toMatchObject({ success: false, code: 'persistence_error' });
    expect(await count()).toBe(0);
  });

  test('servidor fora do ar vira a mensagem da lib', async () => {
    await email.disconnect();
    process.env.POSTGRES_URL = 'postgres://u:x@127.0.0.1:1/b';

    expect(await email.send(base)).toEqual({
      success: false,
      code: 'persistence_error',
      error: 'cannot reach the LeadLovers database',
    });
  });

  test('conexões derrubadas no pool: o envio seguinte funciona', async () => {
    await Promise.all(Array.from({ length: 10 }, () => repository().enqueue(base)));
    await admin`SELECT pg_terminate_backend(pid) FROM pg_stat_activity
                WHERE datname = current_database() AND pid <> pg_backend_pid()`;
    await Bun.sleep(500);

    expect(await email.send(base)).toMatchObject({ success: true });
  });

  test('comando preso por mais de 15 s devolve timeout, mas a linha entra quando a trava sai', async () => {
    await admin.begin(async (tx) => {
      await tx`LOCK TABLE dinfo."EmailSequence" IN ACCESS EXCLUSIVE MODE`;
      const start = Date.now();

      expect(await email.send(base)).toEqual({
        success: false,
        code: 'persistence_error',
        error: 'database operation timed out',
      });
      expect(Date.now() - start).toBeWithin(14_000, 20_000);
    });
    await Bun.sleep(1000);

    // O driver desiste sem cancelar o comando no servidor; o SQL Server cancelava.
    expect(await count()).toBe(1);
  }, 40_000);

  test('trava de 20 s: quem espera conexão livre grava quando a trava sai', async () => {
    const lock = admin.begin(async (tx) => {
      await tx`LOCK TABLE dinfo."EmailSequence" IN ACCESS EXCLUSIVE MODE`;
      await Bun.sleep(20_000);
    });
    await Bun.sleep(500);

    const results = await Promise.all(
      Array.from({ length: 25 }, (_, i) => email.send({ ...base, subject: `espera ${i}` })),
    );
    await lock;

    expect(results.filter((x) => x.success)).toHaveLength(15);
    expect(results.filter((x) => !x.success && x.error === 'database operation timed out')).toHaveLength(10);
  }, 60_000);

  test('trava longa: cada 15 s deixam mais um pool inteiro de envios para gravar depois', async () => {
    const wave = async (name: string): Promise<{ timedOut: number; noConnection: number }> => {
      const results = await Promise.all(
        Array.from({ length: 14 }, (_, i) => email.send({ ...base, subject: `${name} ${i}` })),
      );
      const errors = results.map((x) => (x.success ? 'ok' : x.error));
      const total = (error: string): number => errors.filter((x) => x === error).length;
      return {
        timedOut: total('database operation timed out'),
        noConnection: total('database connection timed out while connecting'),
      };
    };

    const waves = await admin.begin(async (tx) => {
      await tx`LOCK TABLE dinfo."EmailSequence" IN ACCESS EXCLUSIVE MODE`;
      return [await wave('a'), await wave('b')];
    });
    await Bun.sleep(1000);

    // O pool de 10 limita cada período, e não a trava inteira.
    for (const { timedOut, noConnection } of waves) {
      expect(timedOut).toBeGreaterThanOrEqual(10);
      expect(timedOut + noConnection).toBe(14);
    }
    expect(await count()).toBe(waves.reduce((sum, x) => sum + x.timedOut, 0));
  }, 90_000);
});
