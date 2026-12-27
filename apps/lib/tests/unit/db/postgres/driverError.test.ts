import { describe, expect, test } from 'bun:test';
import { mapPrismaError } from '../../../../src/db/error-map.js';
import { withPrismaCode } from '../../../../src/db/postgres/driver-error.js';

function rawError(cause: { kind: string; originalCode?: string }): Error {
  return Object.assign(new Error('Raw query failed.'), {
    code: 'P2010',
    meta: { driverAdapterError: { cause } },
  });
}

describe('withPrismaCode', () => {
  test.each([
    ['DatabaseNotReachable', 'cannot reach the LeadLovers database'],
    ['SocketTimeout', 'database operation timed out'],
    ['ConnectionClosed', 'database closed the connection'],
    ['UniqueConstraintViolation', 'database unique constraint violation'],
    ['ForeignKeyConstraintViolation', 'database foreign key constraint violation (likely invalid projectId)'],
    ['TooManyConnections', 'database connection pool exhausted'],
  ])('%s vira "%s"', (kind, message) => {
    expect(mapPrismaError(withPrismaCode(rawError({ kind })))).toBe(message);
  });

  test.each([
    ['57014', 'P1008'],
    ['57P01', 'P1017'],
    ['57P02', 'P1017'],
    ['57P03', 'P1001'],
  ])('SQLSTATE %s vira %s', (originalCode, code) => {
    expect(withPrismaCode(rawError({ kind: 'postgres', originalCode }))).toMatchObject({ code });
  });

  test.each([
    ['timeout exceeded when trying to connect', 'P1002'],
    ['Connection terminated due to connection timeout', 'P1002'],
    ['Query read timeout', 'P1008'],
    ['Connection terminated unexpectedly', 'P1017'],
  ])('erro do pg sem código: "%s" vira %s', (message, code) => {
    expect(withPrismaCode(new Error(message))).toMatchObject({ code, message });
  });

  test('devolve o mesmo objeto, com a mensagem do banco', () => {
    const error = rawError({ kind: 'ForeignKeyConstraintViolation', originalCode: '23503' });

    expect(withPrismaCode(error)).toBe(error);
    expect(error.message).toBe('Raw query failed.');
  });

  test('sem equivalente, o código não muda', () => {
    const error = rawError({ kind: 'postgres', originalCode: '42501' });

    expect(withPrismaCode(error)).toMatchObject({ code: 'P2010' });
  });

  test.each([undefined, null, 'texto', new Error('x')])('%p segue como veio', (error) => {
    expect(withPrismaCode(error)).toBe(error);
  });
});
