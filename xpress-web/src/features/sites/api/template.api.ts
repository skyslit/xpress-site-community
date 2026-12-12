import { client } from '@/lib/http/client'
import {
  blockOverridesResponseSchema,
  customBlockFieldsResponseSchema,
  customBlocksResponseSchema,
  templateListApiItemSchema,
  templateResponseSchema,
  templatesListResponseSchema,
  type CustomBlockCatalogue,
  type CustomTemplateSection,
  type Template,
  type TemplateListItem,
} from './template.schemas'

export const fetchTemplate = async (siteId: string): Promise<Template> => {
  const { data } = await client.get('/sites/v1/template', {
    params: { siteId },
  })
  return templateResponseSchema.parse(data).template
}

export const updateTemplate = async (
  siteId: string,
  template: Pick<Template, 'templateId'>,
): Promise<Template> => {
  const { data } = await client.put(
    '/sites/v1/template',
    { template: { templateId: template.templateId } },
    { params: { siteId } },
  )
  return templateResponseSchema.parse(data).template
}

function getTestStatus(
  test:
    | {
        testSuccess?: boolean | null
        lastDeployJobId?: string | null
      }
    | null
    | undefined,
): TemplateListItem['testStatus'] {
  if (typeof test?.testSuccess === 'boolean') {
    return test.testSuccess ? 'passed' : 'failed'
  }
  if (test?.lastDeployJobId) {
    return 'running'
  }
  return 'not_tested'
}

export const fetchTemplates = async (
  siteId: string,
  options?: { includePublic?: boolean },
): Promise<TemplateListItem[]> => {
  const { data } = await client.get('/templates/v1', {
    params: {
      siteId,
      ...(options?.includePublic ? { includePublic: true } : {}),
    },
  })
  return templatesListResponseSchema
    .parse(data)
    .templates.flatMap((raw) => {
      const parsed = templateListApiItemSchema.safeParse(raw)
      if (!parsed.success) {
        return []
      }
      const template = parsed.data
      const testSha = template.test?.sha?.trim() || null
      const productionSha = template.production?.sha?.trim() || null

      return [
        {
          id: template._id,
          siteId: template.siteId?.trim() || null,
          name: template.name?.trim() || 'Untitled template',
          slug: template.slug?.trim() || null,
          hasProduction: Boolean(productionSha),
          entitlements: template.production?.entitlements ?? [],
          updatedAt: template.updatedAt?.trim() || null,
          lastDeployedBranch: template.lastDeployedBranch?.trim() || null,
          previewFileCount: template.preview?.fileCount ?? null,
          testFileCount: template.test?.fileCount ?? null,
          productionFileCount: template.production?.fileCount ?? null,
          testSha,
          productionSha,
          testStatus: getTestStatus(template.test),
          isInSync: Boolean(testSha && productionSha && testSha === productionSha),
          errorLogs: template.test?.errorLogs ?? [],
          reportUrl: template.test?.reportUrl?.trim() || null,
        },
      ]
    })
}

export const fetchBlockOverrides = async (
  siteId: string,
  blockType: string,
): Promise<CustomTemplateSection[]> => {
  const { data } = await client.get('/templates/v1/block-overrides', {
    params: { siteId, blockType },
  })
  return blockOverridesResponseSchema.parse(data).templates
}

export const fetchCustomBlockFields = async (
  siteId: string,
  templateSlug: string,
  blockKey: string,
): Promise<CustomTemplateSection[]> => {
  const { data } = await client.get('/templates/v1/custom-block-fields', {
    params: { siteId, templateSlug, blockKey },
  })
  return customBlockFieldsResponseSchema.parse(data).templates
}

export const fetchCustomBlocks = async (siteId: string): Promise<CustomBlockCatalogue> => {
  const { data } = await client.get('/templates/v1/custom-blocks', {
    params: { siteId },
  })
  return customBlocksResponseSchema.parse(data)
}
