import { Link } from 'react-router-dom'
import { CheckCircle2, Circle, PartyPopper } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Panel, ProgressBar } from '@/components/ui/display'
import { cn } from '@/lib/cn'
import { guideHref, type GuideStep } from './steps'
import { useSetupGuide } from './useSetupGuide'

/**
 * "Get EMS ready": the MD's checklist on the dashboard. Each step says why it matters and
 * has a "Show me" that opens the right page with a coach pointing at what to do.
 */
export function SetupGuide() {
  const guide = useSetupGuide()
  if (guide.hidden || guide.total === 0) return null
  const allDone = guide.done === guide.total
  const next = guide.steps.find((s) => !guide.isDone(s))
  const groups = [...new Set(guide.steps.map((s) => s.group))]

  return (
    <Panel
      className="mb-6"
      title={allDone ? 'EMS is ready' : 'Get EMS ready for your business'}
      actions={
        <Button size="sm" variant="ghost" onClick={() => guide.setHidden(true)}>
          Hide guide
        </Button>
      }
    >
      {allDone ? (
        <div className="flex items-start gap-3">
          <PartyPopper className="text-flare size-6 shrink-0" aria-hidden />
          <p className="text-sm">
            Every step is done. You can hide this guide now. Open it again any time from Settings.
          </p>
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
            <p className="shrink-0 text-sm font-medium">
              {guide.done} of {guide.total} done
            </p>
            <ProgressBar value={guide.done} max={guide.total} label="Setup progress" />
          </div>
          <p className="text-ink-2 mt-2 text-sm">
            Work through these in order before you take customers. Steps that need data tick
            themselves off; for the rest, check the page and mark it as checked.
          </p>
          {next && (
            <Link
              to={guideHref(next)}
              className="bg-ledger mt-4 inline-flex min-h-11 items-center rounded px-4 text-sm font-semibold text-white"
            >
              Next: {next.title}
            </Link>
          )}
        </>
      )}
      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        {groups.map((group) => (
          <div key={group}>
            <h3 className="text-ink-2 mb-1 text-xs font-semibold tracking-wide uppercase">
              {group}
            </h3>
            <ol>
              {guide.steps
                .filter((s) => s.group === group)
                .map((s) => (
                  <StepRow
                    key={s.id}
                    step={s}
                    number={guide.steps.indexOf(s) + 1}
                    done={guide.isDone(s)}
                  />
                ))}
            </ol>
          </div>
        ))}
      </div>
    </Panel>
  )
}

function StepRow({ step, number, done }: { step: GuideStep; number: number; done: boolean }) {
  return (
    <li className="border-rule flex items-start gap-3 border-b py-3 last:border-b-0">
      {done ? (
        <CheckCircle2 className="text-ledger mt-0.5 size-5 shrink-0" aria-label="Done" />
      ) : (
        <Circle className="text-ink-3 mt-0.5 size-5 shrink-0" aria-label="Not done" />
      )}
      <div className="min-w-0 flex-1">
        <p className={cn('text-sm font-semibold', done && 'text-ink-2')}>
          {number}. {step.title}
        </p>
        {!done && <p className="text-ink-2 mt-0.5 text-sm">{step.why}</p>}
      </div>
      <Link
        to={guideHref(step)}
        className="text-ledger shrink-0 text-sm font-medium underline"
        aria-label={`${done ? 'Review' : 'Show me'}: ${step.title}`}
      >
        {done ? 'Review' : 'Show me'}
      </Link>
    </li>
  )
}
