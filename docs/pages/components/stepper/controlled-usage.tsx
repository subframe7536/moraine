import { Button, Stepper } from '@src'
import type { StepperT } from '@src'
import { createSignal } from 'solid-js'

const STEPS = [
  { value: 'account', label: 'Account', description: 'User credentials' },
  { value: 'profile', label: 'Profile', description: 'Personal details' },
  { value: 'review', label: 'Review', description: 'Confirmation' },
] satisfies Array<StepperT.Item>

export function ControlledUsage() {
  const [step, setStep] = createSignal('account')
  const index = () => STEPS.findIndex((item) => item.value === step())

  const goTo = (offset: number) => {
    const target = STEPS[index() + offset]
    if (target) {
      setStep(target.value)
    }
  }

  return (
    <div class="max-w-xl w-full space-y-4">
      <Stepper
        aria-label="Sign up"
        items={STEPS}
        value={step()}
        onValueChange={setStep}
        navigation="linear"
      />
      <div class="flex gap-2 items-center">
        <Button size="sm" variant="outline" disabled={index() === 0} onClick={() => goTo(-1)}>
          Back
        </Button>
        <Button size="sm" disabled={index() === STEPS.length - 1} onClick={() => goTo(1)}>
          Next
        </Button>
        <p class="text-xs text-muted-foreground ms-auto">value: {step()}</p>
      </div>
    </div>
  )
}
