import { QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { authApi } from '@/api/auth'
import { tokenStore } from '@/api/client'
import { ToastProvider } from '@/components/ui/Toast'
import { AuthProvider } from '@/features/auth/AuthProvider'
import { queryClient } from '@/lib/queryClient'
import { resetMockDb } from '@/mocks/db'
import { routes } from '@/routes/router'

function renderApp() {
  const router = createMemoryRouter(routes, { initialEntries: ['/login'] })
  render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <AuthProvider>
          <RouterProvider router={router} />
        </AuthProvider>
      </ToastProvider>
    </QueryClientProvider>,
  )
  return router
}

async function signInAsMd() {
  const user = userEvent.setup()
  await user.type(await screen.findByLabelText('Email address'), 'md@ems.ng')
  await user.type(screen.getByLabelText('Password'), 'Demo@2026')
  await user.click(screen.getByRole('button', { name: 'Continue' }))
  await user.type(await screen.findByLabelText('Sign-in code'), '123456')
  await user.click(screen.getByRole('button', { name: 'Verify and sign in' }))
  return user
}

describe('setup guide', () => {
  beforeEach(async () => {
    await authApi.logout()
    tokenStore.set(null)
    queryClient.clear()
    resetMockDb()
  })

  it('walks the MD through setup, one page at a time', async () => {
    const router = renderApp()
    const user = await signInAsMd()

    // The checklist: data-backed steps (the demo has staff, plans, products and
    // customers) are already ticked; settings are waiting to be checked.
    const guide = (
      await screen.findByRole('heading', { name: 'Get EMS ready for your business' })
    ).closest('section')!
    expect(await within(guide).findByText('4 of 11 done')).toBeInTheDocument()

    await user.click(within(guide).getByRole('link', { name: /Next: Check your business details/ }))
    expect(router.state.location.pathname).toBe('/settings')
    expect(router.state.location.search).toContain('section=business')
    const coach = await screen.findByRole('complementary', { name: 'Setup guide' })
    expect(within(coach).getByText('Step 1 of 11 · Your business')).toBeInTheDocument()
    expect(await screen.findByLabelText('Registered name')).toBeInTheDocument()

    await user.click(within(coach).getByRole('button', { name: 'Mark as checked' }))
    expect(within(coach).getByText('Done')).toBeInTheDocument()

    // On to the next step: the settings page switches section with it.
    await user.click(within(coach).getByRole('link', { name: /Next: Set your working days/ }))
    expect(router.state.location.search).toContain('section=calendar')
    expect(await screen.findByText('Public holidays')).toBeInTheDocument()

    // Back on the dashboard the tick has counted, and the guide can be hidden.
    await user.click(within(coach).getByRole('button', { name: 'Close the setup guide' }))
    expect(screen.queryByRole('complementary', { name: 'Setup guide' })).not.toBeInTheDocument()
    await router.navigate('/')
    const again = (
      await screen.findByRole('heading', { name: 'Get EMS ready for your business' })
    ).closest('section')!
    expect(await within(again).findByText('5 of 11 done')).toBeInTheDocument()
    await user.click(within(again).getByRole('button', { name: 'Hide guide' }))
    expect(screen.queryByText('Get EMS ready for your business')).not.toBeInTheDocument()

    // Settings brings it back.
    await router.navigate('/settings')
    await user.click(await screen.findByRole('button', { name: 'Setup guide' }))
    expect(
      await screen.findByRole('heading', { name: 'Get EMS ready for your business' }),
    ).toBeInTheDocument()
  }, 60_000) // signs in and visits several pages; slow when the whole suite runs at once
})
