export type FormFieldType =
  | 'text'
  | 'email'
  | 'number'
  | 'textarea'
  | 'select'
  | 'checkbox'
  | 'radio'
  | 'date'

export type FormField = {
  id: string
  type: FormFieldType
  label: string
  placeholder?: string
  required: boolean
  options?: string[]
  validation?: {
    min?: number
    max?: number
    pattern?: string
  }
}

export type SiteForm = {
  id: string
  title: string
  description?: string
  fields: FormField[]
  createdAt: string | Date
  updatedAt: string | Date
  archived: boolean
}
