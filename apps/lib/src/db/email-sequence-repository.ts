export interface NewQueuedEmail {
  projectId: number;
  to: string;
  subject: string;
  message: string;
}

export interface QueuedEmail {
  id: bigint;
  createdAt: Date;
}

export interface IEmailSequenceRepository {
  enqueue(email: NewQueuedEmail): Promise<QueuedEmail>;
}
