import { useEffect, useState, type FormEvent } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { Loader2Icon } from 'lucide-react'
import { usePageTitle } from '@/app/router/usePageTitle'
import { env } from '@/config/env'
import { getBaseDomain } from '@/lib/get-base-domain'
import { cn } from '@/lib/utils'
import { fetchPublicForm, submitPublicForm } from '../api/forms.api'
import { PublicFormField } from '../components/PublicFormField'
import type { FormField, SiteForm } from '../types'

declare global {
  interface Window {
    grecaptcha?: {
      execute: (
        siteKey: string,
        options: { action: string },
      ) => Promise<string>
    }
  }
}

const PublicFormPage = () => {
  usePageTitle('Form')

  const { formId = '' } = useParams()
  const [searchParams] = useSearchParams()
  const theme = searchParams.get('theme') || 'light'
  const isDarkTheme = theme === 'dark'
  const urlPrimaryColor = searchParams.get('primaryColor')
  const primaryColor = urlPrimaryColor ? `#${urlPrimaryColor}` : 'red'

  const [form, setForm] = useState<SiteForm | null>(null)
  const [formData, setFormData] = useState<Record<string, unknown>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [recaptchaLoaded, setRecaptchaLoaded] = useState(false)

  useEffect(() => {
    const load = async () => {
      if (!formId) {
        setLoading(false)
        return
      }
      try {
        const data = await fetchPublicForm(formId)
        setForm(data)
        const initial: Record<string, unknown> = {}
        data.fields.forEach((field) => {
          initial[field.label] = field.type === 'checkbox' ? [] : ''
        })
        setFormData(initial)
      } catch (error) {
        console.error('Failed to fetch form:', error)
        setForm(null)
      } finally {
        setLoading(false)
      }
    }
    void load()
  }, [formId])

  useEffect(() => {
    const siteKey = env.VITE_RECAPTCHA_SITE_KEY
    if (!siteKey) return

    if (window.grecaptcha) {
      setRecaptchaLoaded(true)
      return
    }

    const script = document.createElement('script')
    script.src = `https://www.google.com/recaptcha/api.js?render=${siteKey}`
    script.async = true
    script.defer = true
    script.onload = () => setRecaptchaLoaded(true)
    script.onerror = () => console.error('Failed to load reCAPTCHA script')
    document.head.appendChild(script)
  }, [])

  useEffect(() => {
    const sendHeight = () => {
      const height = document.body.scrollHeight
      window.parent.postMessage({ type: 'formHeight', height, formId }, '*')
    }

    sendHeight()
    if (!window.ResizeObserver) return
    const observer = new ResizeObserver(sendHeight)
    observer.observe(document.body)
    return () => observer.disconnect()
  }, [formId, form, submitted, loading])

  // Transparent iframe chrome so the host site section bg shows through.
  useEffect(() => {
    const html = document.documentElement
    const { body } = document
    const prevHtmlBg = html.style.backgroundColor
    const prevBodyBg = body.style.backgroundColor
    html.style.backgroundColor = 'transparent'
    body.style.backgroundColor = 'transparent'
    return () => {
      html.style.backgroundColor = prevHtmlBg
      body.style.backgroundColor = prevBodyBg
    }
  }, [])

  const validateField = (field: FormField, value: unknown): string => {
    if (
      field.required &&
      (!value || (Array.isArray(value) && value.length === 0))
    ) {
      return `${field.label} is required`
    }

    if (
      field.type === 'email' &&
      value &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value))
    ) {
      return 'Please enter a valid email address'
    }

    if (field.type === 'number' && value) {
      const numValue = Number(value)
      if (
        field.validation?.min !== undefined &&
        numValue < field.validation.min
      ) {
        return `${field.label} must be at least ${field.validation.min}`
      }
      if (
        field.validation?.max !== undefined &&
        numValue > field.validation.max
      ) {
        return `${field.label} must be at most ${field.validation.max}`
      }
    }

    if (
      field.validation?.pattern &&
      value &&
      !new RegExp(field.validation.pattern).test(String(value))
    ) {
      return `${field.label} format is invalid`
    }

    return ''
  }

  const validateForm = () => {
    if (!form) return false
    const nextErrors: Record<string, string> = {}
    let valid = true
    form.fields.forEach((field) => {
      const error = validateField(field, formData[field.label])
      if (error) {
        nextErrors[field.label] = error
        valid = false
      }
    })
    setErrors(nextErrors)
    return valid
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (!validateForm() || !formId) return

    setSubmitting(true)
    try {
      const siteKey = env.VITE_RECAPTCHA_SITE_KEY
      if (!recaptchaLoaded || !window.grecaptcha || !siteKey) {
        alert(
          'reCAPTCHA is required to submit this form. Please refresh the page and try again.',
        )
        return
      }

      let recaptchaToken = ''
      try {
        recaptchaToken = await window.grecaptcha.execute(siteKey, {
          action: 'form_submit',
        })
      } catch (recaptchaError) {
        console.error('Failed to get reCAPTCHA token:', recaptchaError)
        alert('reCAPTCHA verification failed. Please try again.')
        return
      }

      if (!recaptchaToken) {
        alert('reCAPTCHA verification failed. Please try again.')
        return
      }

      let clientIp = 'unknown'
      try {
        const ipResponse = await fetch(
          `https://apex.${getBaseDomain()}/.well-known/ip-address`,
        )
        if (ipResponse.ok) {
          const ipData = (await ipResponse.json()) as { ip?: string }
          clientIp = ipData.ip || 'unknown'
        }
      } catch (ipError) {
        console.warn('Failed to fetch IP address:', ipError)
      }

      await submitPublicForm({
        formId,
        formData,
        clientIp,
        recaptchaToken,
      })
      setSubmitted(true)
    } catch (error) {
      console.error('Error submitting form:', error)
      alert('Failed to submit form. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  const shellClass = cn('w-full bg-transparent', isDarkTheme && 'min-h-screen')

  if (loading) {
    return (
      <div className={cn(shellClass, 'flex items-center justify-center py-8')}>
        <div className="text-center">
          <Loader2Icon className="mx-auto size-8 animate-spin text-blue-600" />
          <p
            className={cn(
              'mt-4',
              isDarkTheme ? 'text-gray-300' : 'text-muted-foreground',
            )}
          >
            Loading form...
          </p>
        </div>
      </div>
    )
  }

  if (!form) {
    return (
      <div className={cn(shellClass, 'flex items-center justify-center py-8')}>
        <div className="text-center">
          <h1
            className={cn(
              'mb-2 text-xl font-bold',
              isDarkTheme ? 'text-white' : 'text-foreground',
            )}
          >
            Form Not Found
          </h1>
          <p className={isDarkTheme ? 'text-gray-300' : 'text-muted-foreground'}>
            The form you&apos;re looking for doesn&apos;t exist or has been
            removed.
          </p>
        </div>
      </div>
    )
  }

  if (submitted) {
    return (
      <div className={cn(shellClass, 'flex items-center justify-center py-8')}>
        <div className="text-center">
          <div
            className={cn(
              'mx-auto mb-4 flex size-12 items-center justify-center rounded-full',
              isDarkTheme ? 'bg-green-900' : 'bg-green-100',
            )}
          >
            <svg
              className={cn(
                'size-6',
                isDarkTheme ? 'text-green-400' : 'text-green-600',
              )}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M5 13l4 4L19 7"
              />
            </svg>
          </div>
          <h1
            className={cn(
              'mb-2 text-xl font-bold',
              isDarkTheme ? 'text-white' : 'text-foreground',
            )}
          >
            Thank You!
          </h1>
          <p className={isDarkTheme ? 'text-gray-300' : 'text-muted-foreground'}>
            Your form has been submitted successfully.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className={shellClass}>
      <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4 p-1">
        {form.fields.map((field) => (
          <PublicFormField
            key={field.id}
            field={field}
            value={formData[field.label]}
            error={errors[field.label]}
            isDarkTheme={isDarkTheme}
            onChange={(value) => {
              setFormData((prev) => ({ ...prev, [field.label]: value }))
              if (errors[field.label]) {
                setErrors((prev) => ({ ...prev, [field.label]: '' }))
              }
            }}
          />
        ))}

        <div className="pt-4">
          <button
            type="submit"
            disabled={submitting || !recaptchaLoaded}
            className="w-full rounded-md px-4 py-3 font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            style={{ backgroundColor: primaryColor }}
          >
            {submitting ? (
              <span className="inline-flex items-center justify-center gap-2">
                <Loader2Icon className="size-5 animate-spin" />
                Submitting...
              </span>
            ) : !recaptchaLoaded ? (
              'Loading reCAPTCHA...'
            ) : (
              'Submit Form'
            )}
          </button>
        </div>
      </form>
    </div>
  )
}

export default PublicFormPage
