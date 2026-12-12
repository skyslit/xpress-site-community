type ButtonShape = 'rectangle' | 'rounded' | 'pill'
export type ButtonShapeOption = ButtonShape | 'default'
export type ButtonBorderOption = 'default' | 'on' | 'off'

export const BUTTON_STYLE_FIELD_KEYS = {
  shape: 'button_shape',
  fontColor: 'button_fontColor',
  borderColor: 'button_borderColor',
  border: 'button_border',
} as const

export type ButtonStyleTemplatePayload = {
  shape?: string
  fontColor?: string
  borderColor?: string
  border?: string
}

export function getButtonStyleInitials(
  styleData: Record<string, unknown> | undefined,
  getTemplatedValue: (dataObj: unknown) => string | undefined,
) {
  return {
    shape: (getTemplatedValue(styleData?.[BUTTON_STYLE_FIELD_KEYS.shape]) ||
      'default') as ButtonShapeOption,
    fontColor: getTemplatedValue(styleData?.[BUTTON_STYLE_FIELD_KEYS.fontColor]) || 'default',
    border: (getTemplatedValue(styleData?.[BUTTON_STYLE_FIELD_KEYS.border]) ||
      'default') as ButtonBorderOption,
    borderColor:
      getTemplatedValue(styleData?.[BUTTON_STYLE_FIELD_KEYS.borderColor]) || 'default',
  }
}

export function buildButtonStyleTemplatePayload(options: {
  shape: ButtonShapeOption
  fontColor: string
  border: ButtonBorderOption
  borderColor: string
}): ButtonStyleTemplatePayload {
  return {
    shape: options.shape === 'default' ? undefined : options.shape,
    fontColor: options.fontColor === 'default' ? undefined : options.fontColor,
    border: options.border === 'default' ? undefined : options.border,
    borderColor: options.borderColor === 'default' ? undefined : options.borderColor,
  }
}

export function applyButtonStyleTemplate(
  dataObj: Record<string, unknown>,
  templateData: ButtonStyleTemplatePayload,
  setTemplatedValue: (dataObj: unknown, newValue: string | undefined) => unknown,
): Record<string, unknown> {
  const acc = { ...dataObj }
  const keyMap: Record<keyof ButtonStyleTemplatePayload, string> = {
    shape: BUTTON_STYLE_FIELD_KEYS.shape,
    fontColor: BUTTON_STYLE_FIELD_KEYS.fontColor,
    borderColor: BUTTON_STYLE_FIELD_KEYS.borderColor,
    border: BUTTON_STYLE_FIELD_KEYS.border,
  }

  ;(Object.keys(keyMap) as (keyof ButtonStyleTemplatePayload)[]).forEach((payloadKey) => {
    const next = setTemplatedValue(acc[keyMap[payloadKey]], templateData[payloadKey])
    if (next === undefined) delete acc[keyMap[payloadKey]]
    else acc[keyMap[payloadKey]] = next
  })

  return acc
}
