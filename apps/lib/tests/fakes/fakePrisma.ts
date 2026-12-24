import { mock } from 'bun:test';

export interface RawQuery {
  sql: string;
  values: unknown[];
}

export const fakePrisma = {
  adapterUrls: [] as string[],
  adapterError: undefined as unknown,
  clients: 0,
  disconnects: 0,
  queries: [] as RawQuery[],
  rows: [] as unknown[],
  queryError: undefined as unknown,
  reset(): void {
    this.adapterUrls = [];
    this.adapterError = undefined;
    this.clients = 0;
    this.disconnects = 0;
    this.queries = [];
    this.rows = [];
    this.queryError = undefined;
  },
};

class FakePrismaMssql {
  constructor(url: string) {
    if (fakePrisma.adapterError !== undefined) throw fakePrisma.adapterError;
    fakePrisma.adapterUrls.push(url);
  }
}

class FakePrismaClient {
  constructor() {
    fakePrisma.clients += 1;
  }

  async $queryRaw(strings: TemplateStringsArray, ...values: unknown[]): Promise<unknown[]> {
    fakePrisma.queries.push({ sql: strings.join('?').replace(/\s+/g, ' ').trim(), values });
    if (fakePrisma.queryError !== undefined) throw fakePrisma.queryError;
    return fakePrisma.rows;
  }

  async $disconnect(): Promise<void> {
    fakePrisma.disconnects += 1;
  }
}

mock.module('@prisma/adapter-mssql', () => ({ PrismaMssql: FakePrismaMssql }));
mock.module('../../src/generated/prisma/index.js', () => ({ PrismaClient: FakePrismaClient }));
