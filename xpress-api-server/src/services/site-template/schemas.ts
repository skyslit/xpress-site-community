import { z } from 'zod'

export const BUILTIN_TEMPLATE_IDS = ['default', 'dark'] as const

export const BUILTIN_TEMPLATE_LABELS: Record<(typeof BUILTIN_TEMPLATE_IDS)[number], string> = {
  default: 'Standard Light',
  dark: 'Standard Dark',
}

export type Template = {
  templateId: string
  name: string
}

export const templateSchema = z.object({
  templateId: z
    .string()
    .trim()
    .min(1, 'Template id is required'),
})

export const putTemplateBodySchema = z.object({
  template: templateSchema,
})

export class TemplateError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'TemplateError'
    this.status = status
  }
}
