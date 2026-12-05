import { z } from "zod";

const invitationListResponseSchema = z.object({
  invitations: z.array(z.object({
    id: z.string(),
    email: z.string(),
    role: z.string(),
    status: z.enum(["pending", "accepted", "declined", "expired", "revoked", "superseded"]),
    expiresAt: z.string(),
    respondedAt: z.string().nullable(),
    createdAt: z.string(),
  }).strict()),
  hasMore: z.boolean(),
}).strict();

export type InvitationListResponse = z.infer<typeof invitationListResponseSchema>;

export function parseInvitationListResponse(value: unknown): InvitationListResponse {
  const parsed = invitationListResponseSchema.safeParse(value);
  if (!parsed.success) {
    throw new Error("Unable to load organization invitations: invalid response.");
  }
  return parsed.data;
}
