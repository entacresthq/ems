import { useEffect } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { CheckCircle2, X } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { guideHref } from './steps'
import { useSetupGuide } from './useSetupGuide'

/**
 * The "Show me" coach: on the page a setup step opened (?guide=<step>), it points at what to
 * use and lists what to do, then moves on to the next step.
 */
export function GuideCoach() {
  const [params, setParams] = useSearchParams()
  const guide = useSetupGuide()
  const id = params.get('guide')
  const index = guide.steps.findIndex((s) => s.id === id)
  const step = index >= 0 ? guide.steps[index] : undefined
  const target = step?.target

  // Point at the target once the page has drawn it.
  useEffect(() => {
    if (!target) return
    let el: Element | null = null
    let tries = 0
    const timer = window.setInterval(() => {
      el = document.querySelector(`[data-tour="${target}"]`)
      if (el || ++tries > 30) {
        window.clearInterval(timer)
        if (!el) return
        el.setAttribute('data-tour-active', '')
        const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
        el.scrollIntoView?.({ block: 'center', behavior: still ? 'auto' : 'smooth' })
      }
    }, 100)
    return () => {
      window.clearInterval(timer)
      el?.removeAttribute('data-tour-active')
    }
  }, [target])

  if (!step) return null
  const done = guide.isDone(step)
  const next = guide.steps.slice(index + 1).find((s) => !guide.isDone(s))
  const close = () =>
    setParams(
      (p) => {
        p.delete('guide')
        return p
      },
      { replace: true },
    )

  return (
    <aside
      aria-label="Setup guide"
      className="border-flare bg-surface shadow-overlay fixed inset-x-4 bottom-4 z-40 mx-auto max-h-[70vh] max-w-md overflow-y-auto rounded border-t-4 p-4 sm:right-6 sm:left-auto sm:mx-0 sm:w-[26rem]"
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-ink-2 text-xs font-semibold tracking-wide uppercase">
          Step {index + 1} of {guide.total} · {step.group}
        </p>
        <button
          type="button"
          onClick={close}
          className="text-ink-2 hover:text-ink -m-2 p-2"
          aria-label="Close the setup guide"
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>
      <h2 className="mt-1 text-base font-semibold">{step.title}</h2>
      <p className="text-ink-2 mt-1 text-sm">{step.why}</p>
      <ol className="mt-3 flex list-decimal flex-col gap-1.5 pl-5 text-sm">
        {step.tips.map((tip) => (
          <li key={tip}>{tip}</li>
        ))}
      </ol>
      {step.optional && !done && <p className="text-ink-2 mt-3 text-sm">{step.optional}</p>}

      {done ? (
        <p className="text-ledger mt-4 flex items-center gap-2 text-sm font-semibold">
          <CheckCircle2 className="size-5" aria-hidden /> Done
        </p>
      ) : step.auto ? (
        <p className="text-ink-2 mt-4 text-sm">This ticks itself off once you’ve added one.</p>
      ) : null}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {!done && (!step.auto || step.optional) && (
          <Button size="sm" variant="primary" onClick={() => guide.setChecked(step.id, true)}>
            {step.auto ? 'Skip this step' : 'Mark as checked'}
          </Button>
        )}
        {done && !step.auto && (
          <Button size="sm" variant="ghost" onClick={() => guide.setChecked(step.id, false)}>
            Undo
          </Button>
        )}
        {next ? (
          <Link to={guideHref(next)} className="text-ledger ml-auto text-sm font-medium underline">
            Next: {next.title}
          </Link>
        ) : (
          <Link to="/" className="text-ledger ml-auto text-sm font-medium underline">
            Back to the checklist
          </Link>
        )}
      </div>
    </aside>
  )
}
