import { z } from 'zod'

export const BUILTIN_TEMPLATES = {
  default: {
    label: 'Standard Light',
    description:
      'Standard Light is a clean, modern theme designed for clarity and readability. With a bright, airy design and excellent contrast, it ensures your content is always easy to read and your products stand out beautifully.',
  },
  dark: {
    label: 'Standard Dark',
    description:
      'Standard Dark is a sleek, contemporary theme that reduces eye strain and creates a sophisticated atmosphere. Perfect for showcasing products with a modern, elegant aesthetic that works beautifully in low-light environments.',
  },
} as const

export type BuiltinTemplateId = keyof typeof BUILTIN_TEMPLATES

export const BUILTIN_TEMPLATE_IDS = Object.keys(BUILTIN_TEMPLATES) as BuiltinTemplateId[]

export function isBuiltinTemplateId(id: string): id is BuiltinTemplateId {
  return id in BUILTIN_TEMPLATES
}

export const templateSchema = z.object({
  templateId: z.string(),
  name: z.string(),
})

export const templateResponseSchema = z.object({
  template: templateSchema,
})

export type Template = z.infer<typeof templateSchema>

const branchProfileSchema = z
  .looseObject({
    fileCount: z.number().nullish(),
    sha: z.string().nullish(),
    lastDeployJobId: z.string().nullish(),
    testSuccess: z.boolean().nullish(),
    errorLogs: z.array(z.string()).nullish(),
    reportUrl: z.string().nullish(),
    entitlements: z.array(z.string()).nullish(),
  })
  .nullish()

export const templateListApiItemSchema = z.object({
  _id: z.string(),
  siteId: z.string().nullish(),
  name: z.string().nullish(),
  slug: z.string().nullish(),
  updatedAt: z.string().nullish(),
  lastDeployedBranch: z.string().nullish(),
  preview: branchProfileSchema,
  test: branchProfileSchema,
  production: branchProfileSchema,
})

export const templatesListResponseSchema = z.object({
  templates: z.array(z.unknown()),
})

export type TemplateTestStatus = 'passed' | 'failed' | 'running' | 'not_tested'

export type TemplateListItem = {
  id: string
  siteId: string | null
  name: string
  slug: string | null
  hasProduction: boolean
  entitlements: string[]
  updatedAt: string | null
  lastDeployedBranch: string | null
  previewFileCount: number | null
  testFileCount: number | null
  productionFileCount: number | null
  testSha: string | null
  productionSha: string | null
  testStatus: TemplateTestStatus
  isInSync: boolean
  errorLogs: string[]
  reportUrl: string | null
}

export const customFieldTypeSchema = z.enum([
  'title',
  'subtitle',
  'paragraph',
  'color',
  'date',
  'image',
  'button',
  'products',
  'categories',
])

export const customOverrideFieldSchema = z.object({
  key: z.string(),
  label: z.string(),
  type: customFieldTypeSchema,
  under: z.string().optional(),
  limit: z.number().int().min(1).max(40).optional(),
})

export type CustomOverrideField = z.infer<typeof customOverrideFieldSchema>

const customTemplateSectionSchema = z.object({
  slug: z.string(),
  name: z.string(),
  fields: z.array(z.unknown()).transform((fields) =>
    fields.flatMap((field) => {
      const parsed = customOverrideFieldSchema.safeParse(field)
      return parsed.success ? [parsed.data] : []
    }),
  ),
})

export type CustomTemplateSection = z.infer<typeof customTemplateSectionSchema>

export const blockOverridesResponseSchema = z.object({
  blockType: z.string(),
  templates: z.array(customTemplateSectionSchema),
})

export const customBlockFieldsResponseSchema = z.object({
  templateSlug: z.string(),
  blockKey: z.string(),
  templates: z.array(customTemplateSectionSchema),
})

export const customBlocksResponseSchema = z.object({
  templates: z.array(
    z.object({
      slug: z.string(),
      name: z.string(),
      blocks: z.array(
        z.object({
          key: z.string(),
          name: z.string(),
          description: z.string().optional().default(''),
          hasItems: z.boolean().optional().default(false),
        }),
      ),
    }),
  ),
})

export type CustomBlockCatalogue = z.infer<typeof customBlocksResponseSchema>

export function templateDisplayName(
  templateId: string,
  customTemplates: TemplateListItem[] = [],
): string {
  if (isBuiltinTemplateId(templateId)) {
    return BUILTIN_TEMPLATES[templateId].label
  }
  return (
    customTemplates.find((template) => template.slug === templateId)?.name ?? templateId
  )
}
