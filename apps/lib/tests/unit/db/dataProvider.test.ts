import { afterEach, describe, expect, test } from 'bun:test';
import { parseDataProvider } from '../../../src/db/dataProvider.js';

const original = process.env.DATA_PROVIDER;

afterEach(() => {
  if (original === undefined) delete process.env.DATA_PROVIDER;
  else process.env.DATA_PROVIDER = original;
});

// A query na URL força uma nova avaliação do módulo, que lê a flag ao carregar.
async function load(query: string): Promise<typeof import('../../../src/db/dataProvider.js')> {
  const path = `../../../src/db/dataProvider.ts?${query}`;
  return import(path);
}

describe('DATA_PROVIDER', () => {
  test.each([undefined, '', 'sqlserver'])('%p usa sqlserver', (value) => {
    expect(parseDataProvider(value)).toBe('sqlserver');
  });

  test('postgres é um valor conhecido', () => {
    expect(parseDataProvider('postgres')).toBe('postgres');
  });

  test.each(['xpto', 'SQLSERVER', ' '])('recusa %p', (value) => {
    expect(() => parseDataProvider(value)).toThrow(
      `DATA_PROVIDER inválido: "${value}". Valores aceitos: sqlserver, postgres.`,
    );
  });

  test('lê a variável de ambiente uma vez, ao carregar o módulo', async () => {
    process.env.DATA_PROVIDER = 'postgres';
    const loaded = await load('postgres');
    process.env.DATA_PROVIDER = 'sqlserver';

    expect(loaded.dataProvider).toBe('postgres');
  });

  test('com valor inválido, o módulo não carrega', async () => {
    process.env.DATA_PROVIDER = 'xpto';

    await expect(load('invalido')).rejects.toThrow('DATA_PROVIDER inválido: "xpto"');
  });
});
