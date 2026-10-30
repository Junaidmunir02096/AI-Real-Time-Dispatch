import { z } from 'zod'

export const copilotQuerySchema = z.object({
  question: z.string().trim().min(2).max(500),
})

export type CopilotQuery = z.infer<typeof copilotQuerySchema>
