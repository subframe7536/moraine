import { Button, Stepper } from '@src'
import type { StepperT } from '@src'
import { createSignal } from 'solid-js'

export function VerticalUsage() {
  const [step, setStep] = createSignal('repository')

  const StepPanel = (props: { text: string; action: string; next: string }) => (
    <div class="p-4 border border-border rounded-lg space-y-3">
      <p class="text-sm text-muted-foreground">{props.text}</p>
      <Button size="sm" onClick={() => setStep(props.next)}>
        {props.action}
      </Button>
    </div>
  )

  const steps: Array<StepperT.Item> = [
    {
      value: 'repository',
      label: 'Repository',
      description: 'Connect a Git provider',
      icon: 'i-lucide:git-branch',
      content: () => (
        <StepPanel text="Import the project from GitHub." action="Continue" next="build" />
      ),
    },
    {
      value: 'build',
      label: 'Build',
      description: 'Install and compile',
      icon: 'i-lucide:hammer',
      content: () => (
        <StepPanel text="Run pnpm install and pnpm build." action="Continue" next="deploy" />
      ),
    },
    {
      value: 'deploy',
      label: 'Deploy',
      description: 'Publish to production',
      icon: 'i-lucide:rocket',
      content: () => (
        <StepPanel
          text="The site is live on the edge network."
          action="Start over"
          next="repository"
        />
      ),
    },
  ]

  return (
    <div class="max-w-xl w-full">
      <Stepper
        aria-label="Deployment"
        orientation="vertical"
        items={steps}
        value={step()}
        onValueChange={setStep}
        navigation="linear"
      />
    </div>
  )
}
