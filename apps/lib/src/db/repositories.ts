import type { IEmailSequenceRepository } from './email-sequence-repository.js';
import { PostgresEmailSequenceRepository } from './postgres/postgres-email-sequence-repository.js';
import { checkPostgresAtBoot } from './postgres/prisma.js';
import { registerRepository } from './registerRepository.js';
import { SqlServerEmailSequenceRepository } from './sqlserver-email-sequence-repository.js';

export const emailSequenceRepository = registerRepository<IEmailSequenceRepository>(
  'EmailSequenceRepository',
  {
    sqlserver: SqlServerEmailSequenceRepository,
    postgres: PostgresEmailSequenceRepository,
  },
);

checkPostgresAtBoot();
