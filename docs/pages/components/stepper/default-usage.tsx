import { Stepper } from '@src'
import type { StepperT } from '@src'

const STEPS = [
  {
    value: 'cart',
    label: 'Cart',
    description: 'Review items',
    content: () => <p class="text-sm text-muted-foreground">Two items are ready to check out.</p>,
  },
  {
    value: 'shipping',
    label: 'Shipping',
    description: 'Delivery address',
    content: () => <p class="text-sm text-muted-foreground">Enter where the order should go.</p>,
  },
  {
    value: 'payment',
    label: 'Payment',
    description: 'Billing details',
    content: () => (
      <p class="text-sm text-muted-foreground">Confirm the card and place the order.</p>
    ),
  },
] satisfies Array<StepperT.Item>

export function DefaultUsage() {
  return (
    <div class="max-w-xl w-full">
      <Stepper aria-label="Checkout" items={STEPS} defaultValue="shipping" />
    </div>
  )
}
