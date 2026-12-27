import { mock } from 'bun:test';
import { createRequire } from 'node:module';

export interface RawQuery {
  sql: string;
  values: unknown[];
}

export const fakePrisma = {
  adapterUrls: [] as string[],
  adapterError: undefined as unknown,
  postgresConfigs: [] as unknown[],
  clients: 0,
  postgresClients: 0,
  disconnects: 0,
  queries: [] as RawQuery[],
  rows: [] as unknown[],
  queryError: undefined as unknown,
  reset(): void {
    this.adapterUrls = [];
    this.adapterError = undefined;
    this.postgresConfigs = [];
    this.clients = 0;
    this.postgresClients = 0;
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

class FakePrismaPg {
  constructor(config: unknown) {
    fakePrisma.postgresConfigs.push(config);
  }
}

class FakeClient {
  async $queryRaw(strings: TemplateStringsArray, ...values: unknown[]): Promise<unknown[]> {
    fakePrisma.queries.push({ sql: strings.join('?').replace(/\s+/g, ' ').trim(), values });
    if (fakePrisma.queryError !== undefined) throw fakePrisma.queryError;
    return fakePrisma.rows;
  }

  async $disconnect(): Promise<void> {
    fakePrisma.disconnects += 1;
  }
}

class FakePrismaClient extends FakeClient {
  constructor() {
    super();
    fakePrisma.clients += 1;
  }
}

class FakePostgresPrismaClient extends FakeClient {
  constructor() {
    super();
    fakePrisma.postgresClients += 1;
  }
}

mock.module('@prisma/adapter-mssql', () => ({ PrismaMssql: FakePrismaMssql }));
// O código carrega este com require, que resolve outro arquivo do pacote (CommonJS).
mock.module(createRequire(import.meta.url).resolve('@prisma/adapter-pg'), () => ({
  PrismaPg: FakePrismaPg,
}));
mock.module('../../src/generated/prisma/index.js', () => ({ PrismaClient: FakePrismaClient }));
mock.module('../../src/generated/prisma-postgres/index.js', () => ({
  PrismaClient: FakePostgresPrismaClient,
}));
