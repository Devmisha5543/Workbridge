const BASE_URL = (process.env.BASE_URL || 'http://localhost:3000').replace(/\/$/, '')
const stamp = Date.now()
const initialPassword = 'smoke-pass-123'
let clientPassword = initialPassword
const accounts = {}
const projectIds = new Set()
const milestoneIds = new Set()
const jobIds = new Set()
let clientADeleted = false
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
  for (const projectId of (clientADeleted ? [] : projectIds)) {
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
  for (const projectId of (clientADeleted ? [] : projectIds)) {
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

  const profileUpdate = await expectStatus('profile extensions and skill normalization', '/api/me', 200, {
    method: 'PATCH',
    token: accounts.freelancerA.token,
    json: {
      name: 'Smoke freelancer A', email: accounts.freelancerA.email,
      title: 'Full stack developer', bio: 'Temporary profile bio',
      skills: ' React,  Node.js , MySQL ', portfolioUrl: 'https://example.com/work',
      hourlyRate: 45.5, availability: 'Limited',
    },
  })
  if (profileUpdate.user.skills !== 'React, Node.js, MySQL' || profileUpdate.user.portfolio_url !== 'https://example.com/work' || Number(profileUpdate.user.hourly_rate) !== 45.5 || profileUpdate.user.availability !== 'Limited') {
    throw new Error('profile extension response mismatch')
  }
  await expectStatus('javascript portfolio URL rejected', '/api/me', 400, {
    method: 'PATCH', token: accounts.freelancerA.token,
    json: { name: 'Smoke freelancer A', email: accounts.freelancerA.email, portfolioUrl: 'javascript:alert(1)' },
  })
  const partialProfile = await expectStatus('partial profile update preserves extensions', '/api/me', 200, {
    method: 'PATCH', token: accounts.freelancerA.token,
    json: { name: 'Smoke freelancer A', email: accounts.freelancerA.email, title: 'Updated title', bio: 'Updated bio' },
  })
  if (partialProfile.user.skills !== 'React, Node.js, MySQL' || partialProfile.user.portfolio_url !== 'https://example.com/work' || Number(partialProfile.user.hourly_rate) !== 45.5 || partialProfile.user.availability !== 'Limited') {
    throw new Error('omitted profile extension fields were not preserved')
  }
  const freelancerProfile = await expectStatus('client freelancer profile and live counts', `/api/freelancers/${accounts.freelancerA.user.id}`, 200, {
    token: accounts.clientA.token,
  })
  if (freelancerProfile.completed_projects_count !== 0 || freelancerProfile.approved_milestones_count !== 1 || freelancerProfile.user.skills !== 'React, Node.js, MySQL') {
    throw new Error('freelancer profile counts or fields mismatch')
  }
  await expectStatus('freelancer can view own profile', `/api/freelancers/${accounts.freelancerA.user.id}`, 200, {
    token: accounts.freelancerA.token,
  })
  await expectStatus('freelancer blocked from another freelancer profile', `/api/freelancers/${accounts.freelancerA.user.id}`, 403, {
    token: accounts.freelancerB.token,
  })

  const jobResult = await expectStatus('client posts job', '/api/jobs', 201, {
    method: 'POST', token: accounts.clientA.token,
    json: {
      title: `Smoke job ${stamp}`, description: 'Temporary job board smoke test', category: 'Development',
      skills: 'Node.js, React', budgetMin: 100, budgetMax: 300, deadline: '2027-02-01',
      clientId: accounts.clientB.user.id,
    },
  })
  const jobId = jobResult.job.id
  jobIds.add(jobId)
  if (jobResult.job.client_id !== accounts.clientA.user.id || jobResult.job.proposal_count !== 0) throw new Error('job creation response or ownership mismatch')
  await expectStatus('freelancer job board search and filters', `/api/jobs?q=${encodeURIComponent('smoke job')}&category=Development&minBudget=90&maxBudget=350&sort=budget_high`, 200, {
    token: accounts.freelancerA.token,
  }).then((jobs) => {
    if (!jobs.some((job) => job.id === jobId && job.has_applied === false && job.my_proposal_status === null)) throw new Error('job search/filter response mismatch')
  })
  const openJobDetail = await expectStatus('freelancer reads open job detail', `/api/jobs/${jobId}`, 200, { token: accounts.freelancerA.token })
  if (openJobDetail.job.id !== jobId || openJobDetail.job.has_applied !== false || openJobDetail.job.my_proposal_status !== null) throw new Error('open job detail response mismatch')
  await expectStatus('client B blocked from private job detail', `/api/jobs/${jobId}`, 403, { token: accounts.clientB.token })
  const myJobs = await expectStatus('client lists own jobs', '/api/jobs/mine', 200, { token: accounts.clientA.token })
  if (!myJobs.some((job) => job.id === jobId && job.proposal_count === 0)) throw new Error('client jobs list mismatch')
  await expectStatus('edit job', `/api/jobs/${jobId}`, 200, {
    method: 'PATCH', token: accounts.clientA.token, json: { title: `Edited smoke job ${stamp}`, skills: ' Node.js , React ' },
  })
  await expectStatus('close job', `/api/jobs/${jobId}`, 200, {
    method: 'PATCH', token: accounts.clientA.token, json: { status: 'Closed' },
  })
  await expectStatus('closed job blocks proposal', `/api/jobs/${jobId}/proposals`, 409, {
    method: 'POST', token: accounts.freelancerA.token,
    json: { coverLetter: 'Temporary proposal', proposedAmount: 200, estimatedDays: 10 },
  })
  await expectStatus('reopen job', `/api/jobs/${jobId}`, 200, {
    method: 'PATCH', token: accounts.clientA.token, json: { status: 'Open' },
  })
  const firstProposalData = { coverLetter: 'I can deliver this temporary project.', proposedAmount: 215.75, estimatedDays: 12 }
  const firstProposal = await expectStatus('freelancer submits proposal', `/api/jobs/${jobId}/proposals`, 201, {
    method: 'POST', token: accounts.freelancerA.token, json: firstProposalData,
  })
  await expectStatus('duplicate proposal rejected', `/api/jobs/${jobId}/proposals`, 409, {
    method: 'POST', token: accounts.freelancerA.token, json: firstProposalData,
  })
  await expectStatus('freelancer withdraws proposal', `/api/proposals/${firstProposal.proposal.id}`, 200, {
    method: 'DELETE', token: accounts.freelancerA.token,
  })
  const chosenProposal = await expectStatus('freelancer reapplies', `/api/jobs/${jobId}/proposals`, 201, {
    method: 'POST', token: accounts.freelancerA.token, json: firstProposalData,
  })
  const competingProposal = await expectStatus('second freelancer submits proposal', `/api/jobs/${jobId}/proposals`, 201, {
    method: 'POST', token: accounts.freelancerB.token,
    json: { coverLetter: 'I can also deliver this temporary project.', proposedAmount: 250, estimatedDays: 15 },
  })
  const proposals = await expectStatus('client lists applicant profiles', `/api/jobs/${jobId}/proposals`, 200, { token: accounts.clientA.token })
  if (proposals.length !== 2 || !proposals.some((p) => p.freelancer_skills === '' && p.freelancer_availability === 'Available' && p.freelancer_has_avatar === false && p.completed_projects_count === 0 && p.approved_milestones_count === 0)) {
    throw new Error('applicant list safe profile fields or counts mismatch')
  }
  await expectStatus('client B blocked from applicant list', `/api/jobs/${jobId}/proposals`, 403, { token: accounts.clientB.token })
  await expectStatus('client B blocked from proposal status edit', `/api/proposals/${chosenProposal.proposal.id}`, 403, {
    method: 'PATCH', token: accounts.clientB.token, json: { status: 'Shortlisted' },
  })
  await expectStatus('client B blocked from job deletion', `/api/jobs/${jobId}`, 403, { method: 'DELETE', token: accounts.clientB.token })
  await expectStatus('client B blocked from job edit', `/api/jobs/${jobId}`, 403, {
    method: 'PATCH', token: accounts.clientB.token, json: { title: 'Forbidden edit' },
  })
  await expectStatus('client B blocked from hiring', `/api/proposals/${chosenProposal.proposal.id}/accept`, 403, {
    method: 'POST', token: accounts.clientB.token, json: { createInitialMilestone: true },
  })
  await expectStatus('freelancer B blocked from withdrawing another proposal', `/api/proposals/${chosenProposal.proposal.id}`, 403, {
    method: 'DELETE', token: accounts.freelancerB.token,
  })
  await expectStatus('freelancer blocked from posting jobs', '/api/jobs', 403, {
    method: 'POST', token: accounts.freelancerA.token,
    json: { title: 'Forbidden', description: 'Forbidden', category: 'Development' },
  })
  const myProposals = await expectStatus('freelancer lists own proposals', '/api/proposals/mine', 200, { token: accounts.freelancerA.token })
  if (!myProposals.some((p) => p.id === chosenProposal.proposal.id && p.job_title === `Edited smoke job ${stamp}`)) throw new Error('own proposal summary mismatch')
  await expectStatus('client shortlists proposal', `/api/proposals/${chosenProposal.proposal.id}`, 200, {
    method: 'PATCH', token: accounts.clientA.token, json: { status: 'Shortlisted' },
  })
  await expectStatus('direct proposal acceptance rejected', `/api/proposals/${chosenProposal.proposal.id}`, 400, {
    method: 'PATCH', token: accounts.clientA.token, json: { status: 'Accepted' },
  })
  const hire = await expectStatus('client atomically hires freelancer', `/api/proposals/${chosenProposal.proposal.id}/accept`, 201, {
    method: 'POST', token: accounts.clientA.token, json: { createInitialMilestone: true },
  })
  projectIds.add(hire.project.id)
  if (hire.proposal.status !== 'Accepted' || hire.job.status !== 'Hired' || hire.milestone?.status !== 'Pending' || hire.milestone?.escrow_status != null || Number(hire.milestone?.amount) !== 215.75 || hire.milestone?.due_date?.slice(0, 10) !== '2027-02-01') {
    throw new Error('atomic hire response or initial milestone mismatch')
  }
  const hiredJobDetail = await expectStatus('applicant can read hired job detail', `/api/jobs/${jobId}`, 200, { token: accounts.freelancerA.token })
  if (hiredJobDetail.job.status !== 'Hired' || hiredJobDetail.job.my_proposal_status !== 'Accepted') throw new Error('hired applicant job detail mismatch')
  const hiredApplicants = await expectStatus('competing proposal rejected after hire', `/api/jobs/${jobId}/proposals`, 200, { token: accounts.clientA.token })
  if (hiredApplicants.find((p) => p.id === competingProposal.proposal.id)?.status !== 'Rejected') throw new Error('competing proposal was not rejected')
  await expectStatus('hired job cannot be edited', `/api/jobs/${jobId}`, 409, {
    method: 'PATCH', token: accounts.clientA.token, json: { title: 'Cannot edit' },
  })
  await expectStatus('hired job cannot be deleted', `/api/jobs/${jobId}`, 409, { method: 'DELETE', token: accounts.clientA.token })

  const cascadeJob = await expectStatus('client B creates cascade test job', '/api/jobs', 201, {
    method: 'POST', token: accounts.clientB.token,
    json: { title: `Cascade smoke job ${stamp}`, description: 'Temporary cascade test', category: 'Testing' },
  })
  jobIds.add(cascadeJob.job.id)
  await expectStatus('freelancer B applies to cascade test job', `/api/jobs/${cascadeJob.job.id}/proposals`, 201, {
    method: 'POST', token: accounts.freelancerB.token,
    json: { coverLetter: 'Temporary cascade proposal', proposedAmount: 20, estimatedDays: 2 },
  })
  await expectStatus('client B closes cascade test job', `/api/jobs/${cascadeJob.job.id}`, 200, {
    method: 'PATCH', token: accounts.clientB.token, json: { status: 'Closed' },
  })
  const openCascadeJob = await expectStatus('client B creates open cascade test job', '/api/jobs', 201, {
    method: 'POST', token: accounts.clientB.token,
    json: { title: `Open cascade smoke job ${stamp}`, description: 'Temporary open cascade test', category: 'Testing' },
  })
  jobIds.add(openCascadeJob.job.id)
  await expectStatus('freelancer B applies to open cascade job', `/api/jobs/${openCascadeJob.job.id}/proposals`, 201, {
    method: 'POST', token: accounts.freelancerB.token,
    json: { coverLetter: 'Temporary open cascade proposal', proposedAmount: 22, estimatedDays: 3 },
  })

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
  await expectStatus('freelancer A avatar upload', '/api/me/avatar', 200, {
    method: 'POST', token: accounts.freelancerA.token,
    body: multipartFile('avatar', 'freelancer-a.png', 'image/png'),
  })
  const freelancerAvatarForClient = await expectStatus('client can view freelancer avatar', `/api/users/${accounts.freelancerA.user.id}/avatar`, 200, { token: accounts.clientA.token })
  if (!(freelancerAvatarForClient instanceof Blob)) throw new Error('freelancer avatar fetch did not return an image')
  await expectStatus('shared freelancer can view client avatar', `/api/users/${accounts.clientA.user.id}/avatar`, 200, { token: accounts.freelancerA.token })
  await expectStatus('unrelated freelancer avatar access denied', `/api/users/${accounts.freelancerB.user.id}/avatar`, 403, { token: accounts.freelancerA.token })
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

  await expectStatus('reassign project before freelancer deletion', `/api/projects/${reassignableProject.id}`, 200, {
    method: 'PATCH', token: accounts.clientA.token,
    json: { freelancerId: accounts.freelancerA.user.id },
  })
  await expectStatus('unassigned freelancer account deletion cascades proposals', '/api/me', 200, {
    method: 'DELETE', token: accounts.freelancerB.token,
    json: { password: accounts.freelancerB.password },
  })
  await expectStatus('client account deletion cascades open and closed jobs', '/api/me', 200, {
    method: 'DELETE', token: accounts.clientB.token,
    json: { password: accounts.clientB.password },
  })
  await expectStatus('deleted client jobs are gone', `/api/jobs/${cascadeJob.job.id}`, 404, { token: accounts.freelancerA.token })
  await expectStatus('deleted client open jobs are gone', `/api/jobs/${openCascadeJob.job.id}`, 404, { token: accounts.freelancerA.token })
  await expectStatus('client account deletion cascades hired job', '/api/me', 200, {
    method: 'DELETE', token: accounts.clientA.token, json: { password: clientPassword },
  })
  clientADeleted = true
  await expectStatus('deleted hired job is gone', `/api/jobs/${jobId}`, 404, { token: accounts.freelancerA.token })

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
