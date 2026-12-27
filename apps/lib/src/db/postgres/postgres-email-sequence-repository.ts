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
      VALUES (${projectId}, ${to}, ${storable(subject)}, ${storable(message)}, (statement_timestamp() AT TIME ZONE 'America/Sao_Paulo'), (statement_timestamp() AT TIME ZONE 'America/Sao_Paulo'), 1, true, 0, -1, 1)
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

// O SQL Server grava o caractere nulo e a metade de emoji. O Postgres recusa o nulo (22021), e com a
// metade o `pg` no Bun 1.3 erra o tamanho do parâmetro: a linha é recusada ou perde o fim do texto.
function storable(text: string): string {
  return text.replaceAll('\0', '').toWellFormed();
}
