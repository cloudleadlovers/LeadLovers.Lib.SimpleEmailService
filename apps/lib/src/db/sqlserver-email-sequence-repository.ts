import type {
  IEmailSequenceRepository,
  NewQueuedEmail,
  QueuedEmail,
} from './email-sequence-repository.js';
import { getPrisma } from './prisma.js';

export class SqlServerEmailSequenceRepository implements IEmailSequenceRepository {
  private readonly prisma = getPrisma();

  async enqueue({ projectId, to, subject, message }: NewQueuedEmail): Promise<QueuedEmail> {
    const inserted = await this.prisma.$queryRaw<
      Array<{ EmailCodi: bigint; EmailDataCada: Date }>
    >`
      INSERT INTO dinfo..EmailSequence (ProjCodi, EmailPara, EmailAssunto, EmailMsg, EmailDataCada, EmailDataEnviar, StatCodi, EmailHtml, EmailTentativas, EmailPrioridade, EmailTipoEnvi)
      OUTPUT INSERTED.EmailCodi, INSERTED.EmailDataCada
      VALUES (${projectId}, ${to}, ${subject}, ${message}, GETDATE(), GETDATE(), 1, 1, 0, -1, 1)
    `;
    const head = inserted[0];
    if (!head) {
      throw new Error('insert returned no rows');
    }
    return { id: head.EmailCodi, createdAt: head.EmailDataCada };
  }
}
