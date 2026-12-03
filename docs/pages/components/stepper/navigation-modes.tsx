import { Stepper, Tabs } from '@src'
import type { StepperT } from '@src'
import { createSignal } from 'solid-js'

type Navigation = NonNullable<StepperT.Base['navigation']>

const MODES = [
  { value: 'none', label: 'none' },
  { value: 'linear', label: 'linear' },
  { value: 'free', label: 'free' },
] satisfies Array<{ value: Navigation; label: string }>

const STEPS = [
  { value: 'address', label: 'Address', icon: 'i-lucide:map-pinned' },
  { value: 'shipping', label: 'Shipping', icon: 'i-lucide:truck' },
  { value: 'payment', label: 'Payment', icon: 'i-lucide:credit-card' },
  { value: 'confirm', label: 'Confirm', icon: 'i-lucide:circle-check' },
] satisfies Array<StepperT.Item>

export function NavigationModes() {
  const [navigation, setNavigation] = createSignal<Navigation>('linear')

  return (
    <div class="max-w-xl w-full space-y-4">
      <Tabs
        aria-label="Navigation mode"
        size="sm"
        items={MODES}
        value={navigation()}
        onValueChange={(value) => setNavigation(value as Navigation)}
      />
      <Stepper
        aria-label="Checkout"
        items={STEPS}
        defaultValue="shipping"
        navigation={navigation()}
      />
    </div>
  )
}
