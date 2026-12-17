import { beforeEach, describe, expect, it } from 'vitest'
import { isApiError, tokenStore } from '@/api/client'
import { customersApi } from '@/api/customers'
import { officersApi } from '@/api/officers'
import type { CustomerInput } from '@/types'
import { db, resetMockDb } from '../db'
import { issueAccess } from '../utils'

// A business with no branches or account officers registers customers at head office,
// looked after by the MD.

async function apiError(promise: Promise<unknown>) {
  try {
    await promise
  } catch (e) {
    if (isApiError(e)) return e
  }
  throw new Error('Expected the request to fail')
}

const body = (
  branchId: string,
  officerId: string,
  extra: Partial<CustomerInput> = {},
): CustomerInput => ({
  firstName: 'Bisi',
  lastName: 'Adeyemi',
  otherNames: '',
  gender: 'female',
  dateOfBirth: '1985-04-12',
  phone: '0802 111 2233',
  altPhone: null,
  email: null,
  bvn: null,
  address: '4 Ikotun Rd',
  area: '',
  occupation: 'Trader',
  branchId,
  officerId,
  nextOfKin: null,
  guarantors: [],
  ...extra,
})

describe('a business without branches or officers', () => {
  let hq: string
  let md: string

  beforeEach(() => {
    resetMockDb()
    const data = db()
    // Strip the seed down to head office and the MD.
    const head = data.branches.find((b) => b.kind === 'headquarters')!
    const director = data.staff.find((s) => s.role === 'md')!
    data.branches = [head]
    data.staff = [director]
    hq = head.id
    md = director.id
    tokenStore.set(issueAccess(md))
  })

  it('offers the MD as the officer at head office', async () => {
    const page = await officersApi.list(hq)
    expect(page.results.map((o) => o.id)).toEqual([md])
  })

  it('registers a customer at head office without a collection area', async () => {
    const made = await customersApi.create(body(hq, md))
    expect(made.branchId).toBe(hq)
    expect(made.officerId).toBe(md)
  })

  it('still asks for an area when head office has some', async () => {
    db().branches[0]!.areas = ['Shop']
    const e = await apiError(customersApi.create(body(hq, md)))
    expect(e.fieldErrors.area).toBeDefined()
  })
})
