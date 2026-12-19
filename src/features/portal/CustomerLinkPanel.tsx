import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Copy, MessageSquare, RotateCcw, Sparkles } from 'lucide-react'
import { isApiError } from '@/api/client'
import { customerLinkApi } from '@/api/portal'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Panel } from '@/components/ui/display'
import { useToast } from '@/components/ui/Toast'
import { useCurrentUser } from '@/features/auth/AuthProvider'
import { config } from '@/config'
import { SMS_READY } from '@/lib/features'
import { hasPermission } from '@/lib/permissions'
import { formatPhone } from '@/lib/phone'
import type { Customer } from '@/types'

const linkKey = (id: string) => ['customers', 'portal-link', id] as const

/**
 * The customer's private link: they open it, enter the last 4 digits of their phone
 * number, and see their savings, thrift, loans and transactions. Read-only for them.
 */
export function CustomerLinkPanel({ customer }: { customer: Customer }) {
  const user = useCurrentUser()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [busy, setBusy] = useState<'send' | null>(null)
  const [confirmReset, setConfirmReset] = useState(false)
  const link = useQuery({
    queryKey: linkKey(customer.id),
    queryFn: () => customerLinkApi.get(customer.id),
    // The demo has no server to keep links on.
    enabled: !config.useMocks && customer.status !== 'pending_approval',
    retry: (count, e) => !(isApiError(e) && e.code === 'upgrade_required') && count < 2,
  })
  if (config.useMocks || customer.status === 'pending_approval') return null
  if (isApiError(link.error) && link.error.code === 'upgrade_required') {
    return (
      <UpgradeForLink
        firstName={customer.firstName}
        canUpgrade={hasPermission(user, 'settings.manage')}
      />
    )
  }

  const copy = async () => {
    if (!link.data) return
    try {
      await navigator.clipboard.writeText(link.data.url)
      toast({
        title: 'Link copied',
        description: 'Paste it into WhatsApp or a message to the customer.',
      })
    } catch {
      toast({ title: 'Couldn’t copy', description: 'Select the link and copy it yourself.' })
    }
  }

  const send = async () => {
    setBusy('send')
    try {
      const res = await customerLinkApi.send(customer.id)
      toast({
        title: res.smsStatus === 'failed' ? 'The text didn’t go' : 'Link sent',
        description:
          res.smsStatus === 'failed'
            ? 'Copy the link and share it another way.'
            : `Texted to ${formatPhone(customer.phone)}.`,
      })
    } catch (e) {
      toast({ title: 'The text didn’t go', description: isApiError(e) ? e.message : undefined })
    } finally {
      setBusy(null)
    }
  }

  return (
    <Panel title="Customer link">
      <div className="flex flex-col gap-3 text-sm">
        <p className="text-ink-2">
          {customer.firstName} can see their savings, thrift, loans and transactions with this link,
          after entering the last 4 digits of their phone number.
          {SMS_READY ? '' : ' Copy it and send it to them on WhatsApp.'}
        </p>
        {link.isPending ? (
          <p className="text-ink-3">Loading…</p>
        ) : link.isError ? (
          <p className="text-brick">Couldn’t load the link.</p>
        ) : (
          <code className="bg-paper border-rule block rounded border px-3 py-2 font-mono text-xs break-all select-all">
            {link.data.url}
          </code>
        )}
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            icon={<Copy className="size-4" aria-hidden />}
            onClick={() => void copy()}
            disabled={!link.data}
          >
            Copy
          </Button>
          {SMS_READY && (
            <Button
              size="sm"
              icon={<MessageSquare className="size-4" aria-hidden />}
              onClick={() => void send()}
              loading={busy === 'send'}
              disabled={!link.data}
            >
              Send by SMS
            </Button>
          )}
          {hasPermission(user, 'customers.edit') && (
            <Button
              size="sm"
              variant="ghost"
              icon={<RotateCcw className="size-4" aria-hidden />}
              onClick={() => setConfirmReset(true)}
              disabled={!link.data}
            >
              Reset
            </Button>
          )}
        </div>
      </div>
      <ConfirmDialog
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        title="Reset the customer’s link?"
        confirmLabel="Reset link"
        tone="danger"
        onConfirm={async () => {
          const res = await customerLinkApi.reset(customer.id)
          queryClient.setQueryData(linkKey(customer.id), res)
          toast({
            title: 'Link reset',
            description: 'The old link no longer works. Send the customer the new one.',
          })
        }}
      >
        <p className="text-sm">
          The link {customer.firstName} has now stops working at once. Do this if the link was
          shared with someone it shouldn’t have been. Then send them the new link.
        </p>
      </ConfirmDialog>
    </Panel>
  )
}

/** The plan doesn't include customer links: say what they'd get, and how to get it. */
function UpgradeForLink({ firstName, canUpgrade }: { firstName: string; canUpgrade: boolean }) {
  return (
    <Panel title="Customer link">
      <div className="flex flex-col gap-3 text-sm">
        <p className="text-ink-2">
          Give {firstName} a private link to check their own savings, payments and transactions on
          their phone, without calling you.
        </p>
        <p className="text-ink-3">Customer links come with the Growth plan and above.</p>
        {canUpgrade ? (
          <div>
            <Link
              to="/subscription"
              className="bg-ledger hover:bg-ledger-strong inline-flex items-center gap-2 rounded px-3 py-1.5 text-sm font-medium text-white"
            >
              <Sparkles className="size-4" aria-hidden />
              Upgrade
            </Link>
          </div>
        ) : (
          <p className="text-ink-3">Ask your MD to upgrade your plan.</p>
        )}
      </div>
    </Panel>
  )
}
