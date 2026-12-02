import { QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { ToastProvider } from '@/components/ui/Toast'
import { AuthProvider } from '@/features/auth/AuthProvider'
import { queryClient } from '@/lib/queryClient'
import { server } from '@/mocks/node'
import { api } from '@/mocks/utils'
import { routes } from '@/routes/router'

// SynchGate's replies (ems/views/portal.py), in its snake_case shape.
const SUMMARY = {
  business: { name: 'Ayo Thrift Society', phone: '08031112222' },
  customer: { first_name: 'Bisi', last_name: 'Adeyemi', customer_number: 'C0100001' },
  accounts: [
    {
      id: 'a1',
      account_number: '0110000001',
      type: 'savings',
      product_name: null,
      status: 'active',
      balance: '25000.00',
      opened_at: '2026-11-01T09:00:00+01:00',
      last_transaction_at: null,
      target: null,
      thrift: null,
    },
    {
      id: 'a2',
      account_number: '0121000002',
      type: 'thrift',
      product_name: 'Daily ₦1,000',
      status: 'active',
      balance: '12000.00',
      opened_at: '2026-11-01T09:00:00+01:00',
      last_transaction_at: null,
      target: null,
      thrift: { contribution: '1000.00', frequency: 'daily', paid: 12, length: 31 },
    },
  ],
  loans: [
    {
      id: 'l1',
      loan_number: 'LN01000001',
      account_number: '0131000003',
      product_name: 'Market loan',
      status: 'active',
      kind: 'cash',
      principal: '100000.00',
      total_repayable: '109230.77',
      amount_paid: '20000.00',
      outstanding: '89230.77',
      arrears: '0.00',
      days_in_arrears: 0,
      penalties_charged: '0.00',
      frequency: 'weekly',
      installment_amount: '10923.08',
      installment_count: 10,
      next_due_date: '2026-12-09',
      next_due_amount: '10923.08',
      maturity_date: '2027-02-03',
      schedule: [
        { number: 1, due_date: '2026-12-02', amount: '10923.08', paid: '10923.08', status: 'paid' },
        { number: 2, due_date: '2026-12-09', amount: '10923.08', paid: '0.00', status: 'upcoming' },
      ],
    },
  ],
}

function renderPortal() {
  const router = createMemoryRouter(routes, { initialEntries: ['/c/k3X9pQ2vT7mLzR4a'] })
  render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <AuthProvider>
          <RouterProvider router={router} />
        </AuthProvider>
      </ToastProvider>
    </QueryClientProvider>,
  )
}

describe('customer link', () => {
  beforeEach(() => {
    queryClient.clear()
    server.use(
      http.get(api('/portal/:token/'), () =>
        HttpResponse.json({ business: SUMMARY.business, first_name: 'Bisi' }),
      ),
      http.post(api('/portal/:token/unlock/'), async ({ request }) => {
        const body = (await request.json()) as { phone_last4: string }
        return body.phone_last4 === '2233'
          ? HttpResponse.json({ session: 'signed-pass', expires_in: 7200 })
          : HttpResponse.json(
              {
                phone_last4: [
                  "Those digits don't match the phone number your business has for you. 4 tries left.",
                ],
              },
              { status: 400 },
            )
      }),
      http.get(api('/portal/:token/summary/'), ({ request }) =>
        request.headers.get('X-Portal-Session') === 'signed-pass'
          ? HttpResponse.json(SUMMARY)
          : HttpResponse.json(
              { detail: 'Enter the digits again.', code: 'locked_out' },
              { status: 401 },
            ),
      ),
      http.get(api('/portal/:token/transactions/'), () =>
        HttpResponse.json({
          count: 1,
          next: null,
          previous: null,
          results: [
            {
              id: 't1',
              reference: 'EMS26120200001',
              type: 'deposit',
              label: 'Deposit',
              direction: 'credit',
              amount: '25000.00',
              balance_after: '25000.00',
              account_number: '0110000001',
              status: 'posted',
              created_at: '2026-12-02T10:00:00+01:00',
            },
          ],
        }),
      ),
    )
  })

  it('asks for the phone digits, then shows the customer their accounts', async () => {
    renderPortal()
    const user = userEvent.setup()
    expect(await screen.findByRole('heading', { name: 'Hello Bisi' })).toBeInTheDocument()
    expect(screen.queryByText('₦25,000.00')).not.toBeInTheDocument()

    const digits = screen.getByLabelText('Last 4 digits of your phone number')
    await user.type(digits, '1111')
    await user.click(screen.getByRole('button', { name: 'See my accounts' }))
    expect(await screen.findByText(/don't match the phone number/)).toBeInTheDocument()

    await user.clear(digits)
    await user.type(digits, '2233')
    await user.click(screen.getByRole('button', { name: 'See my accounts' }))
    expect(await screen.findByRole('heading', { name: 'Bisi Adeyemi' })).toBeInTheDocument()
    expect(screen.getAllByText('₦25,000.00').length).toBeGreaterThan(0)
    expect(screen.getByText(/12 of 31 daily contributions/)).toBeInTheDocument()
    expect(screen.getByText('₦89,230.77')).toBeInTheDocument()
    const transactions = screen.getByRole('heading', { name: 'Transactions' }).closest('section')!
    expect(await within(transactions).findByText('Deposit')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /See repayment schedule/ }))
    expect(screen.getByText('Paid')).toBeInTheDocument()
  })
})
