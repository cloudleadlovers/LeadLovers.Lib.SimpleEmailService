import type {
  IEmailSequenceRepository,
  NewQueuedEmail,
  QueuedEmail,
} from '../email-sequence-repository.js';
import { withPrismaCode } from './driver-error.js';
import { getPostgresPrisma } from './prisma.js';

export class PostgresEmailSequenceRepository implements IEmailSequenceRepository {
  private readonly prisma = getPostgresPrisma();

  async enqueue({ projectId, to, subject, message }: NewQueuedEmail): Promise<QueuedEmail> {
    const inserted = await this.prisma.$queryRaw<
      Array<{ EmailCodi: bigint; EmailDataCada: Date }>
    >`
      INSERT INTO dinfo."EmailSequence" ("ProjCodi", "EmailPara", "EmailAssunto", "EmailMsg", "EmailDataCada", "EmailDataEnviar", "StatCodi", "EmailHtml", "EmailTentativas", "EmailPrioridade", "EmailTipoEnvi")
      VALUES (${projectId}, ${to}, ${withoutNull(subject)}, ${withoutNull(message)}, (statement_timestamp() AT TIME ZONE 'America/Sao_Paulo'), (statement_timestamp() AT TIME ZONE 'America/Sao_Paulo'), 1, true, 0, -1, 1)
      RETURNING "EmailCodi", "EmailDataCada"
    `.catch((error: unknown) => {
      throw withPrismaCode(error);
    });
    const head = inserted[0];
    if (!head) {
      throw new Error('insert returned no rows');
    }
    return { id: head.EmailCodi, createdAt: head.EmailDataCada };
  }
}

// O SQL Server grava o caractere nulo; o Postgres recusa a linha (22021).
function withoutNull(text: string): string {
  return text.replaceAll('\0', '');
}
