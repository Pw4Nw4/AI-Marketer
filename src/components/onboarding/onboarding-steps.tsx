import { Check } from "lucide-react";
import { cn } from "@/lib/utils/cn";

const steps = [
  { n: 1, label: "Business" },
  { n: 2, label: "Ideal customer" },
  { n: 3, label: "Marketing plan" },
];

export function OnboardingSteps({ current }: { current: 1 | 2 | 3 }) {
  return (
    <ol aria-label="Onboarding progress" className="flex flex-wrap items-center gap-x-2 gap-y-2 sm:gap-x-3">
      {steps.map((step, index) => {
        const done = step.n < current;
        const active = step.n === current;
        return (
          <li
            key={step.n}
            aria-current={active ? "step" : undefined}
            className="flex items-center gap-2 sm:gap-3"
          >
            <div
              className={cn(
                "flex items-center gap-2 rounded-full border px-3 py-1.5 text-[13px] font-semibold transition-colors",
                active
                  ? "border-primary bg-primary text-white shadow-[0_8px_18px_-10px_hsl(230_88%_56%/0.9)]"
                  : done
                    ? "border-success/25 bg-success/[0.08] text-success"
                    : "border-border bg-card text-muted-foreground",
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "grid h-5 w-5 place-items-center rounded-full text-[11px] font-bold",
                  active ? "bg-white/20 text-white" : done ? "bg-success text-white" : "bg-secondary text-muted-foreground",
                )}
              >
                {done ? <Check className="h-3 w-3" /> : step.n}
              </span>
              {step.label}
              {done && <span className="sr-only"> (done)</span>}
            </div>
            {index < steps.length - 1 && <span className="h-px w-4 bg-border sm:w-7" aria-hidden="true" />}
          </li>
        );
      })}
    </ol>
  );
}
