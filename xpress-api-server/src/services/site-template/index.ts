import { ObjectId } from 'mongodb'
import { getDb } from '../../db'
import {
  BUILTIN_TEMPLATE_IDS,
  BUILTIN_TEMPLATE_LABELS,
  TemplateError,
  type Template,
} from './schemas'

const SITES_COLLECTION = 'sites'
const USER_TEMPLATES_COLLECTION = 'user_templates'

function isBuiltinTemplateId(templateId: string): boolean {
  return (BUILTIN_TEMPLATE_IDS as readonly string[]).includes(templateId)
}

async function findAccessibleTemplate(siteId: string, templateId: string) {
  return getDb()
    .collection(USER_TEMPLATES_COLLECTION)
    .findOne(
      {
        slug: templateId,
        $or: [{ siteId }, { access: 'public' }],
      },
      { projection: { name: 1, production: 1 } },
    )
}

function displayName(templateId: string, name: unknown): string {
  if (typeof name === 'string' && name.trim()) {
    return name.trim()
  }
  return templateId
}

async function resolveTemplateName(siteId: string, templateId: string): Promise<string> {
  if (isBuiltinTemplateId(templateId)) {
    return BUILTIN_TEMPLATE_LABELS[templateId as keyof typeof BUILTIN_TEMPLATE_LABELS]
  }

  const template = await findAccessibleTemplate(siteId, templateId)
  return displayName(templateId, template?.name)
}

async function assertTemplateSelectable(siteId: string, templateId: string): Promise<string> {
  if (isBuiltinTemplateId(templateId)) {
    return BUILTIN_TEMPLATE_LABELS[templateId as keyof typeof BUILTIN_TEMPLATE_LABELS]
  }

  const template = await findAccessibleTemplate(siteId, templateId)

  if (!template) {
    throw new TemplateError('Template not found for this site', 400)
  }

  const sha =
    typeof template.production?.sha === 'string' ? template.production.sha.trim() : ''
  if (!sha) {
    throw new TemplateError(
      `Deploy “${displayName(templateId, template.name)}” first before you can switch to this template.`,
      400,
    )
  }

  return displayName(templateId, template.name)
}

export async function getTemplate(siteId: string): Promise<Template> {
  const site = await getDb()
    .collection(SITES_COLLECTION)
    .findOne(
      { _id: new ObjectId(siteId) },
      { projection: { 'site.meta.templateId': 1 } },
    )

  if (!site) {
    throw new TemplateError('Site not found', 404)
  }

  const raw = site.site?.meta?.templateId
  const templateId =
    typeof raw === 'string' && raw.trim() ? raw.trim() : BUILTIN_TEMPLATE_IDS[0]

  return {
    templateId,
    name: await resolveTemplateName(siteId, templateId),
  }
}

export async function putTemplate(
  siteId: string,
  template: Pick<Template, 'templateId'>,
): Promise<Template> {
  const name = await assertTemplateSelectable(siteId, template.templateId)

  const result = await getDb()
    .collection(SITES_COLLECTION)
    .updateOne(
      { _id: new ObjectId(siteId) },
      {
        $set: {
          'site.meta.templateId': template.templateId,
        },
      },
    )

  if (result.matchedCount === 0) {
    throw new TemplateError('Site not found', 404)
  }

  return {
    templateId: template.templateId,
    name,
  }
}
