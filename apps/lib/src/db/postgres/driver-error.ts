interface DriverErrorShape {
  message?: string;
  meta?: {
    driverAdapterError?: { cause?: { kind?: string; originalCode?: string } };
  };
}

const CODE_BY_KIND: Record<string, string> = {
  DatabaseNotReachable: 'P1001',
  SocketTimeout: 'P1008',
  ConnectionClosed: 'P1017',
  UniqueConstraintViolation: 'P2002',
  ForeignKeyConstraintViolation: 'P2003',
  TooManyConnections: 'P2024',
};

const CODE_BY_SQLSTATE: Record<string, string> = {
  '57014': 'P1008',
  '57P01': 'P1017',
  '57P02': 'P1017',
  '57P03': 'P1001',
};

// Erros do `pg` sem código. O primeiro cobre também a espera por conexão livre no pool.
const CODE_BY_MESSAGE: Record<string, string> = {
  'timeout exceeded when trying to connect': 'P1002',
  'Connection terminated due to connection timeout': 'P1002',
  'Query read timeout': 'P1008',
  'Connection terminated unexpectedly': 'P1017',
};

/**
 * `$queryRaw` devolve P2010 para quase todo erro e deixa sem código os do `pg`. Põe no erro o código
 * do Prisma que `mapPrismaError` conhece; o que não tem equivalente segue como veio.
 */
export function withPrismaCode(error: unknown): unknown {
  const { message, meta } = (error ?? {}) as DriverErrorShape;
  const { kind, originalCode } = meta?.driverAdapterError?.cause ?? {};
  const code =
    CODE_BY_KIND[kind ?? ''] ??
    CODE_BY_SQLSTATE[originalCode ?? ''] ??
    CODE_BY_MESSAGE[message ?? ''];

  return code ? Object.assign(error as object, { code }) : error;
}
