import { QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { authApi, isChallenge } from '@/api/auth'
import { tokenStore } from '@/api/client'
import { ToastProvider } from '@/components/ui/Toast'
import { queryClient } from '@/lib/queryClient'
import { resetMockDb } from '@/mocks/db'
import { server } from '@/mocks/node'
import { api } from '@/mocks/utils'
import { routes } from '@/routes/router'
import { AuthProvider } from './AuthProvider'

function renderLogin() {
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

async function typeCredentials() {
  const user = userEvent.setup()
  await user.type(await screen.findByLabelText('Email address'), 'md@ems.ng')
  await user.type(screen.getByLabelText('Password'), 'Demo@2026')
  await user.click(screen.getByRole('button', { name: 'Continue' }))
  return user
}

// Each test signs in through the mock server, which is slow when the whole suite runs.
describe('remembered devices', { timeout: 60_000 }, () => {
  beforeEach(async () => {
    await authApi.logout()
    tokenStore.set(null)
    queryClient.clear()
    resetMockDb()
  }, 60_000)

  it('remembers the device unless the box is unticked', async () => {
    const sent: unknown[] = []
    server.events.on('request:start', ({ request }) => {
      if (request.url.endsWith('/auth/otp/verify/'))
        void request
          .clone()
          .json()
          .then((b) => sent.push(b))
    })
    renderLogin()
    const user = await typeCredentials()
    const box = await screen.findByRole('checkbox', { name: /Remember this device/ })
    expect(box).toBeChecked()
    await user.click(box)
    await user.type(screen.getByLabelText('Sign-in code'), '123456')
    await user.click(screen.getByRole('button', { name: 'Verify and sign in' }))
    await screen.findByRole('heading', { name: /Folasade/ })
    expect(sent).toContainEqual(expect.objectContaining({ trust_device: false }))
    server.events.removeAllListeners()
  })

  it('signs straight in, with no code, on a remembered device', async () => {
    // A real session from the demo, then a server that recognises this browser.
    const first = await authApi.login({ email: 'md@ems.ng', password: 'Demo@2026' })
    if (!isChallenge(first)) throw new Error('the demo always asks for a code')
    const me = await authApi.verifyOtp({ challengeId: first.challengeId, code: '123456' })
    const access = tokenStore.get()
    // Signed out again (the refresh cookie goes), but that access token still works.
    await authApi.logout()
    server.use(http.post(api('/auth/login/'), () => HttpResponse.json({ access, user: me })))

    const router = renderLogin()
    await typeCredentials()
    await screen.findByRole('heading', { name: /Folasade/ })
    expect(router.state.location.pathname).toBe('/')
    expect(screen.queryByLabelText('Sign-in code')).not.toBeInTheDocument()
  })
})
