export const STYLE_OMIT_KEYS = ['class', 'style'] as const

export const CONTENT_STYLE_OMIT_KEYS = [...STYLE_OMIT_KEYS, 'children'] as const

export const POLYMORPHIC_OMIT_KEYS = [...STYLE_OMIT_KEYS, 'as'] as const

export const POLYMORPHIC_CONTENT_OMIT_KEYS = [...POLYMORPHIC_OMIT_KEYS, 'children'] as const

export const ROOT_STYLE_OMIT_KEYS = [...STYLE_OMIT_KEYS, 'classes', 'styles'] as const

export const ROOT_CONTENT_OMIT_KEYS = [...ROOT_STYLE_OMIT_KEYS, 'children'] as const

export const POLYMORPHIC_ROOT_CONTENT_OMIT_KEYS = [...ROOT_CONTENT_OMIT_KEYS, 'as'] as const

export const VARIANT_SIZE_OMIT_KEYS = ['variant', 'size'] as const

export const VARIANT_SIZE_TONE_OMIT_KEYS = [...VARIANT_SIZE_OMIT_KEYS, 'tone'] as const

export const CONTROLLABLE_VALUE_OMIT_KEYS = ['value', 'defaultValue', 'onValueChange'] as const

export const FOCUS_EVENT_OMIT_KEYS = ['onFocus', 'onBlur'] as const

export const FORM_CONTROL_OMIT_KEYS = ['name', 'required', 'disabled', 'readOnly'] as const
