interface JourneyStepperProps {
  currentStep: 1 | 2 | 3 | 4;
}

const STEPS = [
  { num: 1, label: 'Account' },
  { num: 2, label: 'Verify Email' },
  { num: 3, label: 'Sport & Team' },
  { num: 4, label: 'Confirmation' },
] as const;

export function JourneyStepper({ currentStep }: JourneyStepperProps) {
  return (
    <ol className="journey-steps" aria-label="Registration progress">
      {STEPS.map((step) => {
        const state =
          step.num < currentStep
            ? 'is-done'
            : step.num === currentStep
              ? 'is-active'
              : 'is-upcoming';
        return (
          <li key={step.num} className={`journey-step ${state}`}>
            <span>0{step.num}</span>
            <b>{step.label}</b>
          </li>
        );
      })}
    </ol>
  );
}
