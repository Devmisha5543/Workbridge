const BASE_URL = (process.env.BASE_URL || 'http://localhost:3000').replace(/\/$/, '')
const stamp = Date.now()
const initialPassword = 'smoke-pass-123'
let clientPassword = initialPassword
const accounts = {}
const projectIds = new Set()
const milestoneIds = new Set()
const completed = []
const cleanupErrors = []

async function call(path, options = {}) {
  const headers = new Headers(options.headers || {})
  if (options.token) headers.set('Authorization', `Bearer ${options.token}`)
  let body = options.body
  if (options.json !== undefined) {
    headers.set('Content-Type', 'application/json')
    body = JSON.stringify(options.json)
  }
  const response = await fetch(`${BASE_URL}${path}`, {
    method: options.method || 'GET',
    headers,
    body,
  })
  const contentType = response.headers.get('content-type') || ''
  let data = null
  if (contentType.includes('application/json')) data = await response.json()
  else if (response.ok) data = await response.blob()
  else data = await response.text()
  return { response, data }
}

async function expectStatus(label, path, expected, options = {}) {
  const result = await call(path, options)
  if (result.response.status !== expected) {
    throw new Error(
      `${label}: expected ${expected}, received ${result.response.status}: ${JSON.stringify(result.data)}`
    )
  }
  completed.push(label)
  return result.data
}

function multipartFile(field, filename, type, contents = 'smoke-test-file') {
  const form = new FormData()
  form.append(field, new Blob([contents], { type }), filename)
  return form
}

async function register(key, role) {
  const email = `smoke_${key}_${stamp}@example.com`
  const data = await expectStatus(`register ${key}`, '/api/register', 201, {
    method: 'POST',
    json: { name: `Smoke ${key}`, email, password: initialPassword, role },
  })
  accounts[key] = { email, password: initialPassword, token: data.token, user: data.user }
  if (!data.token || data.user?.email !== email) throw new Error(`register ${key}: malformed response`)
}

async function login(key) {
  const account = accounts[key]
  const data = await expectStatus(`login ${key}`, '/api/login', 200, {
    method: 'POST',
    json: { email: account.email, password: account.password },
  })
  account.token = data.token
}

async function createProject(key, freelancerId, title) {
  const data = await expectStatus(`create ${title}`, '/api/projects', 201, {
    method: 'POST',
    token: accounts[key].token,
    json: { title, description: 'Temporary smoke-test project', freelancerId },
  })
  projectIds.add(data.id)
  return data
}

async function uploadSubmission(token, milestoneId, filename = 'deliverable.txt') {
  const form = multipartFile('file', filename, 'text/plain')
  form.append('notes', 'temporary smoke test')
  return call(`/api/milestones/${milestoneId}/submissions`, {
    method: 'POST',
    token,
    body: form,
  })
}

async function settleForCleanup() {
  const client = accounts.clientA
  const freelancer = accounts.freelancerA
  if (!client?.token || !freelancer?.token) return
  for (const projectId of projectIds) {
    try {
      const detail = await call(`/api/projects/${projectId}`, { token: client.token })
      if (!detail.response.ok || !Array.isArray(detail.data?.milestones)) continue
      for (const milestone of detail.data.milestones) {
        if (milestone.escrow_status !== 'Funded') continue
        let status = milestone.status
        if (status === 'Funded' || status === 'Revision Requested') {
          const upload = await uploadSubmission(freelancer.token, milestone.id)
          if (upload.response.status !== 201) continue
          status = 'Submitted'
        }
        if (status === 'Submitted') {
          await call(`/api/milestones/${milestone.id}/reviews`, {
            method: 'POST',
            token: client.token,
            json: { decision: 'Approved', feedback: '' },
          })
        }
      }
    } catch (err) {
      cleanupErrors.push(`settle project ${projectId}: ${err.message}`)
    }
  }
}

async function cleanup() {
  await settleForCleanup()
  for (const projectId of projectIds) {
    const account = accounts.clientA
    if (!account?.token) break
    try {
      const result = await call(`/api/projects/${projectId}`, {
        method: 'DELETE',
        token: account.token,
      })
      if (![200, 404].includes(result.response.status)) {
        cleanupErrors.push(`delete project ${projectId}: HTTP ${result.response.status}`)
      }
    } catch (err) {
      cleanupErrors.push(`delete project ${projectId}: ${err.message}`)
    }
  }
  for (const key of ['clientA', 'clientB', 'freelancerA', 'freelancerB']) {
    const account = accounts[key]
    if (!account?.token) continue
    try {
      const result = await call('/api/me', {
        method: 'DELETE',
        token: account.token,
        json: { password: account.password },
      })
      if (![200, 404].includes(result.response.status)) {
        cleanupErrors.push(`delete account ${key}: HTTP ${result.response.status}`)
      }
    } catch (err) {
      cleanupErrors.push(`delete account ${key}: ${err.message}`)
    }
  }
}

let failure = null
try {
  await expectStatus('health', '/api/health', 200)
  await expectStatus('unknown API route', '/api/does-not-exist', 404)
  await expectStatus('unauthenticated current user', '/api/me', 401)

  await register('client_a', 'client')
  accounts.clientA = { ...accounts.client_a, password: initialPassword }
  delete accounts.client_a
  await register('client_b', 'client')
  accounts.clientB = { ...accounts.client_b, password: initialPassword }
  delete accounts.client_b
  await register('freelancer_a', 'freelancer')
  accounts.freelancerA = { ...accounts.freelancer_a, password: initialPassword }
  delete accounts.freelancer_a
  await register('freelancer_b', 'freelancer')
  accounts.freelancerB = { ...accounts.freelancer_b, password: initialPassword }
  delete accounts.freelancer_b

  for (const key of ['clientA', 'clientB', 'freelancerA', 'freelancerB']) {
    await login(key)
    await expectStatus(`${key} current profile`, '/api/me', 200, {
      token: accounts[key].token,
    })
  }
  await expectStatus('client can list freelancers', '/api/freelancers', 200, {
    token: accounts.clientA.token,
  })
  await expectStatus('freelancer cannot list freelancers', '/api/freelancers', 403, {
    token: accounts.freelancerA.token,
  })

  const clientAProject = await createProject(
    'clientA',
    accounts.freelancerA.user.id,
    `Smoke project A ${stamp}`
  )
  const clientBProjectProbe = await expectStatus(
    'client B blocked from project A',
    `/api/projects/${clientAProject.id}`,
    403,
    { token: accounts.clientB.token }
  )
  void clientBProjectProbe
  await expectStatus('freelancer B blocked from project A', `/api/projects/${clientAProject.id}`, 403, {
    token: accounts.freelancerB.token,
  })

  const editedProject = await expectStatus(
    'edit project',
    `/api/projects/${clientAProject.id}`,
    200,
    {
      method: 'PATCH',
      token: accounts.clientA.token,
      json: { title: `Edited smoke project ${stamp}`, description: 'Updated smoke project' },
    }
  )
  if (editedProject.title !== `Edited smoke project ${stamp}`) throw new Error('project edit response mismatch')

  const reassignableProject = await createProject(
    'clientA',
    accounts.freelancerA.user.id,
    `Smoke reassign project ${stamp}`
  )
  const reassigned = await expectStatus(
    'reassign project without dependents',
    `/api/projects/${reassignableProject.id}`,
    200,
    {
      method: 'PATCH',
      token: accounts.clientA.token,
      json: { freelancerId: accounts.freelancerB.user.id },
    }
  )
  if (reassigned.freelancer_id !== accounts.freelancerB.user.id) {
    throw new Error('project reassignment response mismatch')
  }

  const projectWithTime = await createProject(
    'clientA',
    accounts.freelancerA.user.id,
    `Smoke time project ${stamp}`
  )
  const timeEntry = await expectStatus(
    'create time entry',
    `/api/projects/${projectWithTime.id}/time-entries`,
    201,
    {
      method: 'POST',
      token: accounts.freelancerA.token,
      json: { hours: 1.25, description: 'Temporary smoke-test work', workDate: '2026-01-15' },
    }
  )
  await expectStatus('wrong freelancer blocked from time entry patch', `/api/time-entries/${timeEntry.id}`, 403, {
    method: 'PATCH',
    token: accounts.freelancerB.token,
    json: { hours: 1, description: 'No access', workDate: '2026-01-15' },
  })
  await expectStatus('wrong freelancer blocked from time entry delete', `/api/time-entries/${timeEntry.id}`, 403, {
    method: 'DELETE',
    token: accounts.freelancerB.token,
  })
  await expectStatus('edit time entry', `/api/time-entries/${timeEntry.id}`, 200, {
    method: 'PATCH',
    token: accounts.freelancerA.token,
    json: { hours: 2.5, description: 'Edited smoke-test work', workDate: '2026-01-16' },
  })
  await expectStatus('freelancer B blocked from time entry creation', `/api/projects/${clientAProject.id}/time-entries`, 403, {
    method: 'POST',
    token: accounts.freelancerB.token,
    json: { hours: 1, description: 'No access', workDate: '2026-01-15' },
  })
  await expectStatus('reassignment locked after time entry', `/api/projects/${projectWithTime.id}`, 409, {
    method: 'PATCH',
    token: accounts.clientA.token,
    json: { freelancerId: accounts.freelancerB.user.id },
  })
  await expectStatus('delete time entry', `/api/time-entries/${timeEntry.id}`, 200, {
    method: 'DELETE',
    token: accounts.freelancerA.token,
  })

  const milestone = await expectStatus(
    'create milestone',
    `/api/projects/${clientAProject.id}/milestones`,
    201,
    {
      method: 'POST',
      token: accounts.clientA.token,
      json: { title: 'Smoke milestone', description: 'Temporary scope', amount: 25, dueDate: '2026-02-01' },
    }
  )
  milestoneIds.add(milestone.id)
  await expectStatus('delete pending unfunded milestone', `/api/milestones/${milestone.id}`, 200, {
    method: 'DELETE',
    token: accounts.clientA.token,
  })

  const liveMilestone = await expectStatus(
    'create funded lifecycle milestone',
    `/api/projects/${clientAProject.id}/milestones`,
    201,
    {
      method: 'POST',
      token: accounts.clientA.token,
      json: { title: 'Smoke deliverable', description: 'Temporary deliverable', amount: 40, dueDate: null },
    }
  )
  milestoneIds.add(liveMilestone.id)
  await expectStatus('edit milestone', `/api/milestones/${liveMilestone.id}`, 200, {
    method: 'PATCH',
    token: accounts.clientA.token,
    json: { title: 'Edited smoke deliverable', amount: 45, dueDate: '2026-02-02' },
  })
  await expectStatus('client B blocked from milestone submissions', `/api/milestones/${liveMilestone.id}/submissions`, 403, {
    token: accounts.clientB.token,
  })
  await expectStatus('client B blocked from milestone reviews', `/api/milestones/${liveMilestone.id}/reviews`, 403, {
    token: accounts.clientB.token,
  })
  await expectStatus('client B blocked from review mutation', `/api/milestones/${liveMilestone.id}/reviews`, 403, {
    method: 'POST',
    token: accounts.clientB.token,
    json: { decision: 'Approved', feedback: '' },
  })
  await expectStatus('freelancer B blocked from deliverable upload', `/api/milestones/${liveMilestone.id}/submissions`, 403, {
    method: 'POST',
    token: accounts.freelancerB.token,
    body: multipartFile('file', 'blocked.txt', 'text/plain'),
  })
  await expectStatus('fund milestone', `/api/milestones/${liveMilestone.id}/fund`, 200, {
    method: 'POST',
    token: accounts.clientA.token,
  })
  await expectStatus('funded amount is locked', `/api/milestones/${liveMilestone.id}`, 409, {
    method: 'PATCH',
    token: accounts.clientA.token,
    json: { amount: 46 },
  })
  await expectStatus('funded milestone cannot be deleted', `/api/milestones/${liveMilestone.id}`, 409, {
    method: 'DELETE',
    token: accounts.clientA.token,
  })
  await expectStatus('project with funded escrow cannot be deleted', `/api/projects/${clientAProject.id}`, 409, {
    method: 'DELETE',
    token: accounts.clientA.token,
  })
  await expectStatus('client with funded escrow cannot be deleted', '/api/me', 409, {
    method: 'DELETE',
    token: accounts.clientA.token,
    json: { password: clientPassword },
  })
  await expectStatus('assigned freelancer cannot be deleted', '/api/me', 409, {
    method: 'DELETE',
    token: accounts.freelancerA.token,
    json: { password: accounts.freelancerA.password },
  })
  await expectStatus('reassignment locked after milestone', `/api/projects/${clientAProject.id}`, 409, {
    method: 'PATCH',
    token: accounts.clientA.token,
    json: { freelancerId: accounts.freelancerB.user.id },
  })

  const unsupported = multipartFile('file', 'blocked.svg', 'image/svg+xml')
  await expectStatus('unsupported deliverable extension rejected', `/api/milestones/${liveMilestone.id}/submissions`, 400, {
    method: 'POST',
    token: accounts.freelancerA.token,
    body: unsupported,
  })
  const firstSubmission = await uploadSubmission(accounts.freelancerA.token, liveMilestone.id)
  if (firstSubmission.response.status !== 201) {
    throw new Error(`deliverable upload: expected 201, received ${firstSubmission.response.status}`)
  }
  completed.push('deliverable upload')
  const submissionId = firstSubmission.data.submission.id
  await expectStatus('client B blocked from submission download', `/api/submissions/${submissionId}/download`, 403, {
    token: accounts.clientB.token,
  })
  const submissionList = await expectStatus('freelancer B milestone submissions denied', `/api/milestones/${liveMilestone.id}/submissions`, 403, {
    token: accounts.freelancerB.token,
  })
  void submissionList
  const downloaded = await expectStatus('authenticated submission download', `/api/submissions/${submissionId}/download`, 200, {
    token: accounts.clientA.token,
  })
  if (!(downloaded instanceof Blob)) throw new Error('submission download did not return a file')
  await expectStatus('revision with empty feedback rejected', `/api/milestones/${liveMilestone.id}/reviews`, 400, {
    method: 'POST',
    token: accounts.clientA.token,
    json: { decision: 'Revision Requested', feedback: '' },
  })
  await expectStatus('revision requested', `/api/milestones/${liveMilestone.id}/reviews`, 201, {
    method: 'POST',
    token: accounts.clientA.token,
    json: { decision: 'Revision Requested', feedback: 'Please revise this temporary deliverable.' },
  })
  const revisedSubmission = await uploadSubmission(accounts.freelancerA.token, liveMilestone.id, 'revision.txt')
  if (revisedSubmission.response.status !== 201) {
    throw new Error(`deliverable resubmission: expected 201, received ${revisedSubmission.response.status}`)
  }
  completed.push('deliverable resubmission')
  await expectStatus('approve and release escrow', `/api/milestones/${liveMilestone.id}/reviews`, 201, {
    method: 'POST',
    token: accounts.clientA.token,
    json: { decision: 'Approved', feedback: '' },
  })
  const projectDetail = await expectStatus('released escrow visible in project detail', `/api/projects/${clientAProject.id}`, 200, {
    token: accounts.clientA.token,
  })
  if (projectDetail.milestones.find((item) => item.id === liveMilestone.id)?.escrow_status !== 'Released') {
    throw new Error('approval did not return a released escrow state')
  }

  await expectStatus('profile update', '/api/me', 200, {
    method: 'PATCH',
    token: accounts.clientA.token,
    json: {
      name: `Smoke Client Updated ${stamp}`,
      email: `smoke_client_a_updated_${stamp}@example.com`,
      title: 'Smoke profile',
      bio: 'Temporary profile bio',
    },
  })
  accounts.clientA.email = `smoke_client_a_updated_${stamp}@example.com`
  await expectStatus('duplicate profile email rejected', '/api/me', 409, {
    method: 'PATCH',
    token: accounts.clientA.token,
    json: {
      name: 'Smoke Client Updated',
      email: accounts.clientB.email,
      title: '',
      bio: '',
    },
  })
  await expectStatus('client avatar SVG rejected', '/api/me/avatar', 400, {
    method: 'POST',
    token: accounts.clientA.token,
    body: multipartFile('avatar', 'blocked.svg', 'image/svg+xml'),
  })
  await expectStatus('oversized avatar rejected', '/api/me/avatar', 413, {
    method: 'POST',
    token: accounts.clientA.token,
    body: multipartFile('avatar', 'too-large.png', 'image/png', new Uint8Array(2 * 1024 * 1024 + 1)),
  })
  await expectStatus('client A avatar upload', '/api/me/avatar', 200, {
    method: 'POST',
    token: accounts.clientA.token,
    body: multipartFile('avatar', 'client-a.png', 'image/png'),
  })
  await expectStatus('client B avatar upload', '/api/me/avatar', 200, {
    method: 'POST',
    token: accounts.clientB.token,
    body: multipartFile('avatar', 'client-b.png', 'image/png'),
  })
  await expectStatus('unrelated client avatar access denied', `/api/users/${accounts.clientB.user.id}/avatar`, 403, {
    token: accounts.clientA.token,
  })
  const ownAvatar = await expectStatus('authenticated own avatar fetch', `/api/users/${accounts.clientA.user.id}/avatar`, 200, {
    token: accounts.clientA.token,
  })
  if (!(ownAvatar instanceof Blob)) throw new Error('avatar fetch did not return an image')
  await expectStatus('replace avatar', '/api/me/avatar', 200, {
    method: 'POST',
    token: accounts.clientA.token,
    body: multipartFile('avatar', 'client-a-new.webp', 'image/webp'),
  })
  await expectStatus('remove avatar', '/api/me/avatar', 200, {
    method: 'DELETE',
    token: accounts.clientA.token,
  })

  await expectStatus('incorrect current password rejected', '/api/me/password', 401, {
    method: 'PATCH',
    token: accounts.clientA.token,
    json: { currentPassword: 'not-the-current-password', newPassword: 'smoke-pass-456' },
  })
  await expectStatus('password change', '/api/me/password', 200, {
    method: 'PATCH',
    token: accounts.clientA.token,
    json: { currentPassword: clientPassword, newPassword: 'smoke-pass-456' },
  })
  await expectStatus('old password rejected after change', '/api/login', 401, {
    method: 'POST',
    json: { email: accounts.clientA.email, password: clientPassword },
  })
  clientPassword = 'smoke-pass-456'
  accounts.clientA.password = clientPassword
  await login('clientA')

  await expectStatus('health after workflows', '/api/health', 200)
} catch (err) {
  failure = err
} finally {
  await cleanup()
}

if (failure || cleanupErrors.length > 0) {
  if (failure) console.error(`FAIL: ${failure.message}`)
  for (const error of cleanupErrors) console.error(`CLEANUP FAIL: ${error}`)
  console.error(`Smoke test failed (${completed.length} checks completed).`)
  process.exitCode = 1
} else {
  console.log(`Smoke test passed (${completed.length} checks). Temporary data cleanup completed.`)
  process.exitCode = 0
}
