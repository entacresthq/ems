import { QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { authApi } from '@/api/auth'
import { tokenStore } from '@/api/client'
import { ToastProvider } from '@/components/ui/Toast'
import { AuthProvider } from '@/features/auth/AuthProvider'
import { queryClient } from '@/lib/queryClient'
import { db, resetMockDb } from '@/mocks/db'
import { routes } from '@/routes/router'

// A customer who only saves is added with the essentials; loan details and photos are folded away.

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

describe('add a customer', { timeout: 60_000 }, () => {
  beforeEach(async () => {
    await authApi.logout()
    tokenStore.set(null)
    queryClient.clear()
    resetMockDb()
    // A one-person business: head office only, run by the MD.
    const data = db()
    const head = data.branches.find((b) => b.kind === 'headquarters')!
    head.areas = []
    data.branches = [head]
    data.staff = data.staff.filter((s) => s.role === 'md')
  }, 60_000)

  it('needs only the essentials, with loan details and photos folded away', async () => {
    const router = renderApp()
    const user = await signInAsMd()
    await screen.findByText(/Good (morning|afternoon|evening)/)
    await router.navigate('/customers/new')

    const loan = await screen.findByRole('button', { name: /Loan details/ })
    expect(loan).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByLabelText(/BVN/)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Photo and signature/ })).toHaveAttribute(
      'aria-expanded',
      'false',
    )
    expect(await screen.findByText(/Registered at/)).toHaveTextContent(
      /Registered at Headquarters, looked after by/,
    )

    await user.click(loan)
    expect(screen.getByLabelText(/BVN/)).toBeInTheDocument()
    await user.click(loan)

    await user.type(screen.getByLabelText('First name'), 'Amaka')
    await user.type(screen.getByLabelText('Last name'), 'Obi')
    await user.selectOptions(screen.getByLabelText('Gender'), 'female')
    await user.type(screen.getByLabelText('Occupation'), 'Hairdresser')
    await user.type(screen.getByLabelText('Phone number'), '0803 922 0915')
    await user.type(screen.getByLabelText('Home or shop address'), '4 Ikotun Road, Lagos')
    await user.click(screen.getByRole('button', { name: 'Add customer' }))

    expect(await screen.findByText('Amaka Obi added')).toBeInTheDocument()
    expect(router.state.location.pathname).toMatch(/^\/customers\/[^/]+$/)

    // Editing: branch, area and officer stay folded into a line until asked for.
    await router.navigate(`${router.state.location.pathname}/edit`)
    const change = await screen.findByRole('button', {
      name: 'Change the collection area or account officer',
    })
    expect(screen.getByText(/Registered at/)).toHaveTextContent(/looked after by/)
    expect(screen.queryByLabelText('Account officer')).not.toBeInTheDocument()
    await user.click(change)
    expect(screen.getByLabelText('Account officer')).toBeInTheDocument()
  })
})
