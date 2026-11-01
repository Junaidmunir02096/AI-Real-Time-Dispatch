import { z } from 'zod'

export const loginBodySchema = z.object({
  email: z.string().trim().email().max(320).transform((email) => email.toLowerCase()),
  password: z.string().min(1).max(256),
}).strict()

export type LoginInput = z.infer<typeof loginBodySchema>

export const acceptInvitationBodySchema = z.object({
  token: z.string().trim().min(32).max(128),
  password: z.string().min(12).max(128),
}).strict()

export type AcceptInvitationInput = z.infer<typeof acceptInvitationBodySchema>
