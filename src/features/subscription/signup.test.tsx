import { QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { queryClient } from '@/lib/queryClient'
import { server } from '@/mocks/node'
import { api } from '@/mocks/utils'
import { SignupScreen } from './SignupScreen'

const PLANS = {
  plans: [
    {
      code: 'starter',
      name: 'Starter',
      description: '',
      monthly_price: '10000.00',
      max_branches: 1,
      features: [],
    },
    {
      code: 'growth',
      name: 'Growth',
      description: '',
      monthly_price: '25000.00',
      max_branches: 3,
      features: [],
    },
  ],
  trial_days: 14,
  grace_days: 7,
  month_options: [1, 3, 6, 12],
}
const CODE_SENT = {
  verification_id: '3f6c1d2e-0000-4000-8000-000000000001',
  destination_hint: 'ay•••@example.com',
  resend_after: 30,
  expires_in: 900,
}

async function fillForm() {
  const user = userEvent.setup()
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <SignupScreen />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  await user.type(await screen.findByLabelText('Business name'), 'Ayo Thrift Society')
  await user.type(screen.getByLabelText('Head office address'), '12 Egbeda Road, Lagos')
  await user.type(screen.getByLabelText('Business phone'), '08031234567')
  await user.type(screen.getByLabelText('First name'), 'Ayo')
  await user.type(screen.getByLabelText('Last name'), 'Bello')
  await user.type(screen.getByLabelText('Work email'), 'ayo@example.com')
  await user.type(screen.getByLabelText('Mobile number'), '08031234568')
  await user.type(screen.getByLabelText('Password'), 'Strong2026')
  await user.type(screen.getByLabelText('Confirm password'), 'Strong2026')
  await user.click(screen.getByRole('button', { name: 'Start free trial' }))
  return user
}

describe('sign-up', { timeout: 60_000 }, () => {
  const verified: unknown[] = []
  beforeEach(() => {
    queryClient.clear()
    verified.length = 0
    server.use(
      http.get(api('/plans/'), () => HttpResponse.json(PLANS)),
      http.get(api('/signup/check/'), () =>
        HttpResponse.json({ slug: 'ayo-thrift-society', available: true, reason: null }),
      ),
      http.post(api('/signup/'), () => HttpResponse.json(CODE_SENT, { status: 202 })),
      http.post(api('/signup/verify/'), async ({ request }) => {
        const body = (await request.json()) as { code: string }
        verified.push(body)
        if (body.code !== '123456')
          return HttpResponse.json(
            { code: ['That code is incorrect. You have 4 attempts left.'] },
            { status: 400 },
          )
        return HttpResponse.json(
          { id: 'ayo-thrift-society', trial_ends_at: '2027-01-01T10:00:00Z' },
          { status: 201 },
        )
      }),
    )
  })

  it('asks for the emailed code before the business is ready', async () => {
    const user = await fillForm()
    expect(await screen.findByRole('heading', { name: 'Confirm your email' })).toBeInTheDocument()
    expect(screen.getByText('ay•••@example.com')).toBeInTheDocument()
    expect(screen.queryByText('Your EMS is ready')).not.toBeInTheDocument()

    await user.type(screen.getByLabelText('Code'), '000000')
    await user.click(screen.getByRole('button', { name: 'Confirm and create my business' }))
    expect(await screen.findByText(/That code is incorrect/)).toBeInTheDocument()

    await user.clear(screen.getByLabelText('Code'))
    await user.type(screen.getByLabelText('Code'), '123456')
    await user.click(screen.getByRole('button', { name: 'Confirm and create my business' }))
    expect(await screen.findByText('Your EMS is ready')).toBeInTheDocument()
    expect(verified).toEqual([
      { verification_id: CODE_SENT.verification_id, code: '000000' },
      { verification_id: CODE_SENT.verification_id, code: '123456' },
    ])
  })

  it('goes back to the form with what was typed', async () => {
    const user = await fillForm()
    await user.click(await screen.findByRole('button', { name: 'Change your details' }))
    expect(screen.getByLabelText('Business name')).toHaveValue('Ayo Thrift Society')
    expect(screen.getByLabelText('Work email')).toHaveValue('ayo@example.com')
  })
})
