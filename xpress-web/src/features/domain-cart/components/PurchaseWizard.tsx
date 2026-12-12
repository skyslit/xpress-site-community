import { useEffect, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Loader2Icon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  buyFreeDomain,
  createDomainOrder,
  getDomainPurchasePaymentUrl,
  sendDomainOtp,
} from '../api/domains.api'
import { INDIAN_STATES } from '../lib/domain-ui'
import type {
  DomainPurchaseOrder,
  DomainResultUI,
  OrderResponse,
} from '../types'

const GSTIN_PATTERN =
  /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/

type Step = 'registration' | 'otp' | 'review'

type PurchaseWizardProps = {
  domain: DomainResultUI
  siteId: string
  redirectUri: string
  onCancel: () => void
}

export const PurchaseWizard = ({
  domain,
  siteId,
  redirectUri,
  onCancel,
}: PurchaseWizardProps) => {
  const hasSiteId = Boolean(siteId)
  const [step, setStep] = useState<Step>('registration')
  const [form, setForm] = useState<DomainPurchaseOrder>({
    domain: domain.name,
    years: domain.renewalPeriod || 1,
    firstName: '',
    lastName: '',
    address1: '',
    address2: '',
    city: '',
    stateProvince: '',
    postalCode: '',
    country: 'IN',
    emailAddress: '',
    phone: '',
    gstin: '',
    siteId: siteId || undefined,
  })
  const [orderResponse, setOrderResponse] = useState<OrderResponse | null>(null)
  const [showGstinConfirm, setShowGstinConfirm] = useState(false)
  const [showSiteRequired, setShowSiteRequired] = useState(false)
  const [showCancelConfirm, setShowCancelConfirm] = useState(false)

  const updateForm = (patch: Partial<DomainPurchaseOrder>) => {
    setForm((prev) => ({ ...prev, ...patch }))
  }

  const proceedFromRegistration = () => {
    setStep('otp')
  }

  const handleRegistrationSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (!hasSiteId) {
      setShowSiteRequired(true)
      return
    }
    if (!form.stateProvince) {
      toast.error('Please select your state')
      return
    }
    if (!form.gstin?.trim()) {
      setShowGstinConfirm(true)
      return
    }
    if (!GSTIN_PATTERN.test(form.gstin)) {
      toast.error('Please enter a valid GSTIN number')
      return
    }
    proceedFromRegistration()
  }

  return (
    <div className="space-y-4">
      <div className="flex gap-2 text-xs font-medium text-muted-foreground">
        <span className={step === 'registration' ? 'text-foreground' : ''}>
          1. Registration
        </span>
        <span>/</span>
        <span className={step === 'otp' ? 'text-foreground' : ''}>2. OTP</span>
        <span>/</span>
        <span className={step === 'review' ? 'text-foreground' : ''}>
          3. Review
        </span>
      </div>

      {step === 'registration' ? (
        <RegistrationForm
          form={form}
          hasSiteId={hasSiteId}
          onChange={updateForm}
          onSubmit={handleRegistrationSubmit}
        />
      ) : null}

      {step === 'otp' ? (
        <EmailOtpStep
          form={form}
          onBack={() => setStep('registration')}
          onVerified={(otpToken, order) => {
            setForm((prev) => ({ ...prev, otpToken }))
            setOrderResponse(order)
            setStep('review')
          }}
        />
      ) : null}

      {step === 'review' && orderResponse ? (
        <ReviewStep
          form={form}
          order={orderResponse}
          redirectUri={redirectUri}
          onRequestCancel={() => setShowCancelConfirm(true)}
        />
      ) : null}

      <Dialog open={showSiteRequired} onOpenChange={setShowSiteRequired}>
        <DialogContent className="w-[calc(100%-2rem)] sm:w-full sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Site Selection Required</DialogTitle>
            <DialogDescription>
              Please choose a site in order to make a domain purchase.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" onClick={() => setShowSiteRequired(false)}>
              OK
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showGstinConfirm} onOpenChange={setShowGstinConfirm}>
        <DialogContent className="w-[calc(100%-2rem)] sm:w-full sm:max-w-md">
          <DialogHeader className="text-left">
            <DialogTitle>GSTIN Not Provided</DialogTitle>
            <DialogDescription asChild>
              <div className="space-y-2 text-left text-sm text-muted-foreground">
                <p>You haven&apos;t provided a GSTIN number. This means:</p>
                <ul className="list-outside list-disc space-y-1 pl-5 text-left">
                  <li>You won&apos;t be able to claim GST returns</li>
                </ul>
                <p className="text-center font-medium text-foreground">
                  Are you sure you don&apos;t have a GSTIN number?
                </p>
              </div>
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-col-reverse gap-2 sm:flex-row sm:justify-end [&>button]:w-full [&>button]:flex-none sm:[&>button]:w-auto">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setShowGstinConfirm(false)
                const gstinField = document.querySelector(
                  'input[name="gstin"]',
                ) as HTMLInputElement | null
                gstinField?.focus()
              }}
            >
              Add GSTIN
            </Button>
            <Button
              type="button"
              onClick={() => {
                setShowGstinConfirm(false)
                proceedFromRegistration()
              }}
            >
              Yes, Continue Without GSTIN
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showCancelConfirm} onOpenChange={setShowCancelConfirm}>
        <DialogContent className="w-[calc(100%-2rem)] sm:w-full sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Cancel Order</DialogTitle>
            <DialogDescription>
              Are you sure you want to cancel this order? You need to start over
              to register the domain.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-col-reverse gap-2 sm:flex-row sm:justify-end [&>button]:w-full [&>button]:flex-none sm:[&>button]:w-auto">
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowCancelConfirm(false)}
            >
              No, Continue
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                setShowCancelConfirm(false)
                onCancel()
              }}
            >
              Yes, Cancel Order
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

const RegistrationForm = ({
  form,
  hasSiteId,
  onChange,
  onSubmit,
}: {
  form: DomainPurchaseOrder
  hasSiteId: boolean
  onChange: (patch: Partial<DomainPurchaseOrder>) => void
  onSubmit: (event: FormEvent) => void
}) => (
  <form onSubmit={onSubmit} className="space-y-4">
    <h3 className="text-base font-semibold">Registration Information</h3>

    <div className="space-y-1.5">
      <Label htmlFor="years">Registration Period</Label>
      <Input
        id="years"
        value={`${form.years} Year${form.years === 1 ? '' : 's'}`}
        disabled
      />
      <p className="text-xs text-muted-foreground">
        Minimum registration period for this domain
      </p>
    </div>

    <Field
      id="firstName"
      label="First Name"
      value={form.firstName}
      required
      maxLength={50}
      onChange={(value) => onChange({ firstName: value })}
    />
    <Field
      id="lastName"
      label="Last Name"
      value={form.lastName}
      required
      maxLength={50}
      onChange={(value) => onChange({ lastName: value })}
    />
    <Field
      id="emailAddress"
      label="Email Address"
      type="email"
      value={form.emailAddress}
      required
      maxLength={255}
      onChange={(value) => onChange({ emailAddress: value })}
    />
    <Field
      id="phone"
      label="Indian Phone Number"
      type="tel"
      value={form.phone}
      required
      maxLength={10}
      pattern="[0-9]{10}"
      title="Please enter a valid 10 digit mobile number"
      placeholder="10 digit mobile number"
      onChange={(value) => onChange({ phone: value })}
    />

    <div className="border-t pt-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">
      Address
    </div>

    <Field
      id="address1"
      label="Address Line 1"
      value={form.address1}
      required
      maxLength={255}
      placeholder="Street address"
      onChange={(value) => onChange({ address1: value })}
    />
    <Field
      id="address2"
      label="Address Line 2 (Optional)"
      value={form.address2}
      maxLength={255}
      placeholder="Apt, suite, unit (optional)"
      onChange={(value) => onChange({ address2: value })}
    />
    <Field
      id="city"
      label="City"
      value={form.city}
      required
      maxLength={50}
      onChange={(value) => onChange({ city: value })}
    />

    <div className="space-y-1.5">
      <Label htmlFor="stateProvince">State/Province</Label>
      <Select
        value={form.stateProvince || undefined}
        onValueChange={(value) => onChange({ stateProvince: value })}
      >
        <SelectTrigger id="stateProvince" className="w-full">
          <SelectValue placeholder="Select your state" />
        </SelectTrigger>
        <SelectContent>
          {INDIAN_STATES.map((state) => (
            <SelectItem key={state} value={state}>
              {state}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>

    <Field
      id="postalCode"
      label="Postal Code"
      value={form.postalCode}
      required
      maxLength={6}
      onChange={(value) => onChange({ postalCode: value })}
    />

    <div className="space-y-1.5">
      <Label htmlFor="country">Country</Label>
      <Input id="country" value="India" disabled />
      <p className="text-xs text-muted-foreground">
        Currently only serving customers in India
      </p>
    </div>

    <div className="space-y-1.5">
      <Label htmlFor="gstin">GSTIN (Optional)</Label>
      <Input
        id="gstin"
        name="gstin"
        value={form.gstin ?? ''}
        maxLength={15}
        className="uppercase"
        placeholder="Enter 15-digit GSTIN (e.g., 22AAAAA0000A1Z5)"
        onChange={(event) => onChange({ gstin: event.target.value })}
      />
      <p className="text-xs text-muted-foreground">
        Providing a GSTIN will generate an Indian GST invoice for your purchase
      </p>
    </div>

    <Button
      type="submit"
      className="mt-6 mb-4 h-11 w-full"
      variant={hasSiteId ? 'default' : 'secondary'}
    >
      Continue to Verification
    </Button>
  </form>
)

const Field = ({
  id,
  label,
  value,
  onChange,
  type = 'text',
  required,
  maxLength,
  pattern,
  title,
  placeholder,
}: {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  type?: string
  required?: boolean
  maxLength?: number
  pattern?: string
  title?: string
  placeholder?: string
}) => (
  <div className="space-y-1.5">
    <Label htmlFor={id}>{label}</Label>
    <Input
      id={id}
      type={type}
      value={value}
      required={required}
      maxLength={maxLength}
      pattern={pattern}
      title={title}
      placeholder={placeholder}
      onChange={(event) => onChange(event.target.value)}
    />
  </div>
)

const EmailOtpStep = ({
  form,
  onBack,
  onVerified,
}: {
  form: DomainPurchaseOrder
  onBack: () => void
  onVerified: (otpToken: string, order: OrderResponse) => void
}) => {
  const [otp, setOtp] = useState('')
  const [otpToken, setOtpToken] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [resendLoading, setResendLoading] = useState(false)

  const sendOtp = async () => {
    try {
      const data = await sendDomainOtp({
        email: form.emailAddress,
        name: `${form.firstName} ${form.lastName}`,
        domain: form.domain,
        siteId: form.siteId,
      })
      setOtpToken(data.otpToken)
      return data.otpToken
    } catch (error) {
      console.error('Error sending OTP:', error)
      toast.error('Failed to send OTP. Please try again.')
      throw error
    }
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      void sendOtp().catch((error) => {
        console.error('Error sending OTP:', error)
      })
    }, 5000)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one-shot on mount
  }, [])

  const handleVerify = async () => {
    if (otp.length !== 6) {
      toast.error('Please enter a valid 6-digit OTP')
      return
    }
    if (!otpToken) {
      toast.error('OTP token not available. Please resend OTP.')
      return
    }
    setLoading(true)
    try {
      const order = await createDomainOrder(form, otp, otpToken)
      onVerified(otpToken, order)
    } catch (error) {
      console.error('Error verifying OTP and creating order:', error)
      alert(
        error instanceof Error
          ? error.message
          : 'Invalid OTP. Please try again.',
      )
    } finally {
      setLoading(false)
    }
  }

  const handleResend = async () => {
    setResendLoading(true)
    try {
      await sendOtp()
      toast.success('OTP sent successfully!')
    } catch {
      // Error already handled in sendOtp
    } finally {
      setResendLoading(false)
    }
  }

  return (
    <div className="space-y-4">
      <h3 className="text-base font-semibold">Email Verification</h3>
      <p className="text-sm text-muted-foreground">
        We&apos;ve sent a 6-digit verification code to{' '}
        <strong className="text-foreground">{form.emailAddress}</strong>
      </p>
      <div className="space-y-1.5">
        <Label htmlFor="otp">Verification Code</Label>
        <Input
          id="otp"
          value={otp}
          maxLength={6}
          inputMode="numeric"
          className="h-12 text-center font-mono text-xl tracking-[0.4em]"
          placeholder="6-digit code"
          onChange={(event) =>
            setOtp(event.target.value.replace(/\D/g, '').slice(0, 6))
          }
        />
      </div>
      <div className="space-y-2">
        <Button
          type="button"
          className="h-11 w-full"
          disabled={otp.length !== 6 || loading}
          onClick={() => void handleVerify()}
        >
          {loading ? (
            <Loader2Icon className="size-4 animate-spin" />
          ) : (
            'Verify Email'
          )}
        </Button>
        <Button
          type="button"
          variant="outline"
          className="h-10 w-full"
          disabled={resendLoading}
          onClick={() => void handleResend()}
        >
          {resendLoading ? (
            <Loader2Icon className="size-4 animate-spin" />
          ) : (
            'Resend Code'
          )}
        </Button>
        <Button
          type="button"
          variant="ghost"
          className="h-10 w-full"
          onClick={onBack}
        >
          Back to Registration
        </Button>
      </div>
    </div>
  )
}

const ReviewStep = ({
  form,
  order,
  redirectUri,
  onRequestCancel,
}: {
  form: DomainPurchaseOrder
  order: OrderResponse
  redirectUri: string
  onRequestCancel: () => void
}) => {
  const [loading, setLoading] = useState(false)

  const handleConfirm = async () => {
    setLoading(true)
    try {
      if (order.needPayment) {
        window.location.href = getDomainPurchasePaymentUrl(
          order._id,
          order.siteId,
          redirectUri || null,
        )
        return
      }

      await buyFreeDomain(order._id, order.siteId)
      if (redirectUri) {
        window.location.href = redirectUri
      } else {
        alert('Free domain activated successfully!')
      }
    } catch (error) {
      console.error('Error processing domain:', error)
      alert(
        error instanceof Error
          ? error.message
          : 'Failed to process domain. Please try again.',
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-4">
      <h3 className="text-base font-semibold">Review Your Order</h3>

      <div className="rounded-lg border border-green-200 bg-green-50 p-3">
        <p className="font-semibold text-green-700">Domain: {form.domain}</p>
        <p className="text-sm text-muted-foreground">
          Registration Period: {form.years}{' '}
          {form.years === 1 ? 'Year' : 'Years'} (Minimum required)
        </p>
      </div>

      {order.needPayment ? (
        <div className="space-y-2 rounded-lg border bg-muted/40 p-3 text-sm">
          <h4 className="font-semibold">Pricing Breakdown</h4>
          <div className="flex justify-between">
            <span>Base Price:</span>
            <span>₹{order.taxExclusivePrice.toFixed(2)}</span>
          </div>
          {order.additionalCost > 0 ? (
            <div className="flex justify-between">
              <span>Additional Cost:</span>
              <span>₹{order.additionalCost.toFixed(2)}</span>
            </div>
          ) : null}
          <div className="flex justify-between">
            <span>GST ({order.gstRate}%):</span>
            <span>₹{order.gstAmount.toFixed(2)}</span>
          </div>
          <div className="flex justify-between border-t pt-2 font-semibold">
            <span>Total Amount:</span>
            <span className="text-blue-600">₹{order.price.toFixed(2)}</span>
          </div>
          <p className="text-xs text-muted-foreground">Order ID: {order._id}</p>
        </div>
      ) : (
        <div className="rounded-lg border border-green-200 bg-green-50 p-3">
          <p className="font-semibold text-green-700">
            Free Domain Registration
          </p>
          <p className="text-sm text-green-700">
            This domain is available for free registration!
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Order ID: {order._id}
          </p>
        </div>
      )}

      <div className="space-y-3 border-t pt-3 text-sm">
        <div>
          <p className="font-medium">Name</p>
          <p>
            {form.firstName} {form.lastName}
          </p>
        </div>
        <div>
          <p className="font-medium">Email</p>
          <p>{form.emailAddress}</p>
        </div>
        <div>
          <p className="font-medium">Phone</p>
          <p>{form.phone}</p>
        </div>
        {form.gstin ? (
          <div>
            <p className="font-medium">GSTIN</p>
            <p>{form.gstin}</p>
            <p className="text-xs text-muted-foreground">
              GST invoice will be generated for this purchase
            </p>
          </div>
        ) : null}
        <div>
          <p className="font-medium">Address</p>
          <p>
            {form.address1}
            {form.address2 ? (
              <>
                <br />
                {form.address2}
              </>
            ) : null}
            <br />
            {form.city}, {form.stateProvince} {form.postalCode}
            <br />
            {form.country}
          </p>
        </div>
      </div>

      <div className="space-y-2">
        <Button
          type="button"
          className="h-11 w-full"
          disabled={loading}
          onClick={() => void handleConfirm()}
        >
          {loading ? (
            <Loader2Icon className="size-4 animate-spin" />
          ) : order.needPayment ? (
            'Proceed to Payment'
          ) : (
            'Activate Free Domain'
          )}
        </Button>
        <Button
          type="button"
          variant="outline"
          className="h-10 w-full"
          onClick={onRequestCancel}
        >
          Cancel Order
        </Button>
      </div>
    </div>
  )
}
