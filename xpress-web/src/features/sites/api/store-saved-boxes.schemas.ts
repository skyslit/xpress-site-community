import { z } from 'zod'

export const savedBoxSchema = z.object({
  _id: z.string(),
  siteId: z.string().optional(),
  name: z.string().optional(),
  lengthCm: z.number(),
  breadthCm: z.number(),
  heightCm: z.number(),
  createdAt: z.unknown().optional(),
  updatedAt: z.unknown().optional(),
})

export type SavedBox = z.infer<typeof savedBoxSchema>

export const savedBoxesListResponseSchema = z.object({
  items: z.array(savedBoxSchema),
})
