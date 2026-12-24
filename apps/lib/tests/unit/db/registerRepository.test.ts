import { describe, expect, test } from 'bun:test';
import { registerRepository } from '../../../src/db/registerRepository.js';

class SqlServerRepository {}
class PostgresRepository {}

describe('registerRepository', () => {
  test.each([
    ['sqlserver' as const, SqlServerRepository],
    ['postgres' as const, PostgresRepository],
  ])('com %s cria a classe do provedor', (provider, expected) => {
    const create = registerRepository(
      'TesteRepository',
      { sqlserver: SqlServerRepository, postgres: PostgresRepository },
      provider,
    );

    expect(create()).toBeInstanceOf(expected);
  });

  test('sem provedor informado usa o da flag', () => {
    const create = registerRepository('TesteRepository', { sqlserver: SqlServerRepository });

    expect(create()).toBeInstanceOf(SqlServerRepository);
  });

  test('falha citando o repositório sem implementação no provedor', () => {
    expect(() =>
      registerRepository('TesteRepository', { sqlserver: SqlServerRepository }, 'postgres'),
    ).toThrow('DATA_PROVIDER "postgres" ainda não tem implementação de TesteRepository.');
  });
});
