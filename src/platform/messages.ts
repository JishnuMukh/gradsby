import { z } from 'zod';

const MessageSchema = z.discriminatedUnion('type', [
  /** Sent after the content script saved an audit. */
  z.strictObject({ type: z.literal('open-planner') }),
  /** Content script asks whether the user turned the on-page button on for its site. */
  z.strictObject({ type: z.literal('launcher-status') }),
  /** Popup asks for a read. `replace` is the student's yes to dropping a different saved plan. */
  z.strictObject({ type: z.literal('read-audit'), replace: z.boolean() }),
]);
export type Message = z.infer<typeof MessageSchema>;

export function parseMessage(value: unknown): Message | null {
  const parsed = MessageSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/** Only this extension may message itself. Web pages and other extensions carry another id. */
export function isOwnSender(sender: { id?: string }, ownId: string): boolean {
  return sender.id === ownId;
}

export const LauncherStatusSchema = z.object({ enabled: z.boolean() });
export type LauncherStatus = z.infer<typeof LauncherStatusSchema>;

export const ReadAuditReplySchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('saved'), warnings: z.array(z.string()) }),
  z.object({ status: z.literal('failed'), errors: z.array(z.string()).min(1) }),
  /** Nothing was saved, because the read would replace a different plan. */
  z.object({ status: z.literal('replaces') }),
]);
export type ReadAuditReply = z.infer<typeof ReadAuditReplySchema>;
