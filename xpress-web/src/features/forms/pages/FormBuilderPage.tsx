import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  Loader2Icon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
} from 'lucide-react'
import { usePageTitle } from '@/app/router/usePageTitle'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  bootstrapFormBuilderSession,
  readFormBuilderUrlParams,
} from '../bootstrap-form-builder-session'
import {
  createFormBuilderForm,
  deleteFormBuilderForm,
  listFormBuilderForms,
  updateFormBuilderForm,
} from '../api/forms.api'
import { FormEditorSheet } from '../components/FormEditorSheet'
import type { SiteForm } from '../types'

const defaultNewForm = (): SiteForm => ({
  id: '',
  title: 'New Form',
  description: 'Form description',
  fields: [
    {
      id: '1',
      type: 'text',
      label: 'Name',
      placeholder: 'Enter your name',
      required: true,
      options: [],
    },
    {
      id: '2',
      type: 'email',
      label: 'Email',
      placeholder: 'Enter your email',
      required: true,
      options: [],
    },
    {
      id: '3',
      type: 'text',
      label: 'Phone Number',
      placeholder: 'Enter your phone number',
      required: false,
      options: [],
    },
    {
      id: '4',
      type: 'textarea',
      label: 'Message',
      placeholder: 'Enter your message',
      required: false,
      options: [],
    },
  ],
  createdAt: new Date(),
  updatedAt: new Date(),
  archived: false,
})

const FormBuilderPage = () => {
  usePageTitle('Form Builder')

  const [searchParams] = useSearchParams()
  const params = readFormBuilderUrlParams(searchParams)

  const [forms, setForms] = useState<SiteForm[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [archivingId, setArchivingId] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [editingForm, setEditingForm] = useState<SiteForm | null>(null)
  const [tab, setTab] = useState('active')

  const hasSiteId = Boolean(params.siteId)

  useEffect(() => {
    bootstrapFormBuilderSession(params)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one-shot
  }, [])

  useEffect(() => {
    if (!hasSiteId) {
      setLoading(false)
      return
    }

    const load = async () => {
      setLoading(true)
      try {
        const data = await listFormBuilderForms(params.siteId)
        setForms(data)
      } catch (error) {
        console.error('Failed to fetch forms:', error)
        toast.error('Failed to load forms')
      } finally {
        setLoading(false)
      }
    }

    void load()
  }, [hasSiteId, params.siteId])

  const activeForms = forms.filter((form) => !form.archived)
  const archivedForms = forms.filter((form) => form.archived)

  const handleSave = async (formData: SiteForm) => {
    setSaving(true)
    try {
      if (formData.id) {
        const updated = await updateFormBuilderForm(params.siteId, formData)
        setForms((prev) =>
          prev.map((form) => (form.id === formData.id ? updated : form)),
        )
        toast.success('Form updated successfully')
      } else {
        const created = await createFormBuilderForm(params.siteId, {
          title: formData.title,
          description: formData.description,
          fields: formData.fields,
        })
        setForms((prev) => [...prev, created])
        toast.success('Form created successfully')
      }
      setEditingForm(null)
    } catch (error) {
      console.error('Error saving form:', error)
      toast.error('Failed to save form')
    } finally {
      setSaving(false)
    }
  }

  const handleArchiveToggle = async (form: SiteForm, archived: boolean) => {
    setArchivingId(form.id)
    try {
      const updated = await updateFormBuilderForm(params.siteId, {
        ...form,
        archived,
      })
      setForms((prev) =>
        prev.map((item) => (item.id === form.id ? updated : item)),
      )
      toast.success(archived ? 'Form archived successfully' : 'Form unarchived successfully')
    } catch (error) {
      console.error('Error updating archive state:', error)
      toast.error(archived ? 'Failed to archive form' : 'Failed to unarchive form')
    } finally {
      setArchivingId(null)
    }
  }

  const handleDelete = async (form: SiteForm) => {
    const confirmed = window.confirm(
      `Are you sure you want to delete "${form.title}"? This action cannot be undone.`,
    )
    if (!confirmed) return

    setDeletingId(form.id)
    try {
      await deleteFormBuilderForm(params.siteId, form.id)
      setForms((prev) => prev.filter((item) => item.id !== form.id))
      toast.success('Form deleted successfully')
    } catch (error) {
      console.error('Error deleting form:', error)
      toast.error('Failed to delete form')
    } finally {
      setDeletingId(null)
    }
  }

  if (!hasSiteId) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-muted/40 p-6">
        <div className="max-w-md text-center">
          <h1 className="mb-2 text-xl font-semibold">Invalid Request</h1>
          <p className="mb-4 text-sm text-muted-foreground">
            This page cannot be accessed directly. Please check your link and
            try again.
          </p>
          <Button asChild>
            <a href="https://xpress.site">Go to Home</a>
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-muted/40">
      <div className="mx-auto max-w-4xl p-4 sm:p-6">
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold">Form Builder</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Create and manage forms for your applications.
            </p>
          </div>
          <Button type="button" onClick={() => setEditingForm(defaultNewForm())}>
            <PlusIcon className="size-4" />
            Create New Form
          </Button>
        </div>

        <div className="rounded-lg border bg-background p-4 shadow-sm sm:p-6">
          {loading ? (
            <div className="flex justify-center py-12">
              <Loader2Icon className="size-6 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <Tabs value={tab} onValueChange={setTab}>
              <TabsList>
                <TabsTrigger value="active">
                  All Forms ({activeForms.length})
                </TabsTrigger>
                <TabsTrigger value="archived">
                  Archived ({archivedForms.length})
                </TabsTrigger>
              </TabsList>
              <TabsContent value="active" className="mt-4">
                <FormCards
                  forms={activeForms}
                  archivingId={archivingId}
                  deletingId={deletingId}
                  onEdit={setEditingForm}
                  onArchive={(form) => void handleArchiveToggle(form, true)}
                  onUnarchive={(form) => void handleArchiveToggle(form, false)}
                  onDelete={(form) => void handleDelete(form)}
                />
              </TabsContent>
              <TabsContent value="archived" className="mt-4">
                <FormCards
                  forms={archivedForms}
                  archivingId={archivingId}
                  deletingId={deletingId}
                  onEdit={setEditingForm}
                  onArchive={(form) => void handleArchiveToggle(form, true)}
                  onUnarchive={(form) => void handleArchiveToggle(form, false)}
                  onDelete={(form) => void handleDelete(form)}
                />
              </TabsContent>
            </Tabs>
          )}
        </div>
      </div>

      {editingForm ? (
        <FormEditorSheet
          form={editingForm}
          saving={saving}
          onSave={(form) => void handleSave(form)}
          onCancel={() => setEditingForm(null)}
        />
      ) : null}
    </div>
  )
}

const FormCards = ({
  forms,
  archivingId,
  deletingId,
  onEdit,
  onArchive,
  onUnarchive,
  onDelete,
}: {
  forms: SiteForm[]
  archivingId: string | null
  deletingId: string | null
  onEdit: (form: SiteForm) => void
  onArchive: (form: SiteForm) => void
  onUnarchive: (form: SiteForm) => void
  onDelete: (form: SiteForm) => void
}) => {
  if (forms.length === 0) {
    return (
      <p className="py-10 text-center text-sm text-muted-foreground">
        No forms found
      </p>
    )
  }

  return (
    <div className="space-y-3">
      {forms.map((form) => (
        <div key={form.id} className="rounded-lg border p-4">
          <div className="mb-2 flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold">{form.title}</h3>
              {form.description ? (
                <p className="mt-1 text-sm text-muted-foreground">
                  {form.description}
                </p>
              ) : null}
            </div>
            <div className="flex gap-2 text-xs">
              {form.archived ? (
                <span className="rounded bg-orange-100 px-2 py-0.5 text-orange-800">
                  Archived
                </span>
              ) : null}
              <span className="rounded bg-muted px-2 py-0.5">
                {form.fields.length} fields
              </span>
            </div>
          </div>

          <div className="mb-3 flex flex-wrap gap-1">
            {form.fields.slice(0, 3).map((field) => (
              <span
                key={field.id}
                className="rounded bg-muted px-2 py-0.5 text-xs text-muted-foreground"
              >
                {field.label}
              </span>
            ))}
            {form.fields.length > 3 ? (
              <span className="rounded bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                +{form.fields.length - 3} more
              </span>
            ) : null}
          </div>

          <div className="mb-3 flex justify-between text-xs text-muted-foreground">
            <span>
              Created: {new Date(form.createdAt).toLocaleDateString()}
            </span>
            <span>
              Updated: {new Date(form.updatedAt).toLocaleDateString()}
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onEdit(form)}
            >
              <PencilIcon className="size-3.5" />
              Edit
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={archivingId === form.id}
              onClick={() =>
                form.archived ? onUnarchive(form) : onArchive(form)
              }
            >
              {archivingId === form.id ? (
                <Loader2Icon className="size-3.5 animate-spin" />
              ) : form.archived ? (
                <ArchiveRestoreIcon className="size-3.5" />
              ) : (
                <ArchiveIcon className="size-3.5" />
              )}
              {form.archived ? 'Unarchive' : 'Archive'}
            </Button>
            {form.archived ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={deletingId === form.id}
                onClick={() => onDelete(form)}
              >
                {deletingId === form.id ? (
                  <Loader2Icon className="size-3.5 animate-spin" />
                ) : (
                  <Trash2Icon className="size-3.5 text-destructive" />
                )}
                Delete
              </Button>
            ) : null}
          </div>
        </div>
      ))}
    </div>
  )
}

export default FormBuilderPage
