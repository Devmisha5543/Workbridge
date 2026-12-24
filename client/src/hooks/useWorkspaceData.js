import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { apiRequest } from '../api.js'
import { milestoneNeedsAction } from '../format.js'

function sortKeyMilestones(milestones) {
  return [...milestones].sort((a, b) => {
    if (a.needsAction !== b.needsAction) {
      return a.needsAction ? -1 : 1
    }
    const aDue = a.due_date ? String(a.due_date).slice(0, 10) : ''
    const bDue = b.due_date ? String(b.due_date).slice(0, 10) : ''
    const aActiveDue = a.status !== 'Approved' && aDue ? aDue : ''
    const bActiveDue = b.status !== 'Approved' && bDue ? bDue : ''
    if (aActiveDue && bActiveDue && aActiveDue !== bActiveDue) {
      return aActiveDue.localeCompare(bActiveDue)
    }
    if (aActiveDue && !bActiveDue) return -1
    if (!aActiveDue && bActiveDue) return 1
    return (b.id || 0) - (a.id || 0)
  })
}

export function useWorkspaceData(user) {
  const userId = user?.id ?? null
  const userRole = user?.role ?? null
  const requestSeqRef = useRef(0)

  const [projects, setProjects] = useState([])
  const [detailsById, setDetailsById] = useState({})
  const [detailErrorsById, setDetailErrorsById] = useState({})
  const [loading, setLoading] = useState(Boolean(userId))
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [loadVersion, setLoadVersion] = useState(0)

  useEffect(() => {
    if (!userId) {
      requestSeqRef.current += 1
      return
    }

    const requestId = requestSeqRef.current + 1
    requestSeqRef.current = requestId
    let cancelled = false

    apiRequest('/api/projects')
      .then(async (listData) => {
        if (cancelled || requestSeqRef.current !== requestId) return

        const list = Array.isArray(listData) ? listData : []
        setProjects(list)
        setError('')

        if (list.length === 0) {
          setDetailsById({})
          setDetailErrorsById({})
          return
        }

        const settled = await Promise.allSettled(
          list.map((project) => apiRequest(`/api/projects/${project.id}`))
        )

        if (cancelled || requestSeqRef.current !== requestId) return

        const nextDetails = {}
        const nextErrors = {}

        settled.forEach((result, index) => {
          const projectId = list[index].id
          if (result.status === 'fulfilled' && result.value) {
            nextDetails[projectId] = result.value
          } else {
            const err = result.status === 'rejected' ? result.reason : null
            nextErrors[projectId] = err?.status
              ? err.message
              : 'Could not load project details.'
          }
        })

        setDetailsById(nextDetails)
        setDetailErrorsById(nextErrors)
      })
      .catch((err) => {
        if (cancelled || requestSeqRef.current !== requestId) return
        setError(
          err?.status
            ? err.message
            : 'Unable to reach the Workbridge server. Confirm the backend is running and retry.'
        )
      })
      .finally(() => {
        if (!cancelled && requestSeqRef.current === requestId) {
          setLoading(false)
          setRefreshing(false)
        }
      })

    return () => {
      cancelled = true
    }
  }, [userId, loadVersion])

  const refreshWorkspace = useCallback((options = {}) => {
    if (!userId) return
    const silent = Boolean(options.silent)
    if (silent) {
      setRefreshing(true)
    } else {
      setLoading(true)
    }
    setError('')
    setLoadVersion((version) => version + 1)
  }, [userId])

  const refreshProject = useCallback(async (projectId) => {
    if (!userId || !projectId) return
    const currentSeq = requestSeqRef.current

    try {
      const detail = await apiRequest(`/api/projects/${projectId}`)
      if (requestSeqRef.current !== currentSeq || !detail) return

      setDetailsById((prev) => ({
        ...prev,
        [projectId]: detail,
      }))
      setDetailErrorsById((prev) => {
        if (!prev[projectId]) return prev
        const next = { ...prev }
        delete next[projectId]
        return next
      })
      setProjects((prev) =>
        prev.map((item) =>
          item.id === projectId
            ? {
                ...item,
                title: detail.title ?? item.title,
                description: detail.description ?? item.description,
                status: detail.status ?? item.status,
                client_name: detail.client_name ?? item.client_name,
                freelancer_name: detail.freelancer_name ?? item.freelancer_name,
              }
            : item
        )
      )
    } catch (err) {
      if (requestSeqRef.current !== currentSeq) return
      setDetailErrorsById((prev) => ({
        ...prev,
        [projectId]: err?.status
          ? err.message
          : 'Could not refresh project details.',
      }))
    }
  }, [userId])

  const aggregates = useMemo(() => {
    const allMilestones = []
    const allTimeEntries = []

    const statusCounts = {
      Pending: 0,
      Funded: 0,
      Submitted: 0,
      'Revision Requested': 0,
      Approved: 0,
    }

    let milestonesTotalAmount = 0
    let heldInEscrow = 0
    let releasedTotal = 0
    let unfundedTotal = 0
    let totalHours = 0
    let needsActionCount = 0

    projects.forEach((project) => {
      const detail = detailsById[project.id]
      if (!detail) return

      const milestones = Array.isArray(detail.milestones) ? detail.milestones : []
      milestones.forEach((milestone) => {
        const needsAction = milestoneNeedsAction(milestone, userRole)
        if (needsAction) needsActionCount += 1

        const amount = Number(milestone.amount) || 0
        milestonesTotalAmount += amount

        if (milestone.escrow_status === 'Funded') {
          heldInEscrow += amount
        } else if (milestone.escrow_status === 'Released') {
          releasedTotal += amount
        } else if (!milestone.escrow_status) {
          unfundedTotal += amount
        }

        if (Object.hasOwn(statusCounts, milestone.status)) {
          statusCounts[milestone.status] += 1
        }

        allMilestones.push({
          ...milestone,
          project_id: project.id,
          project_title: detail.title || project.title,
          project_status: detail.status || project.status,
          client_name: detail.client_name || project.client_name,
          freelancer_name: detail.freelancer_name || project.freelancer_name,
          needsAction,
        })
      })

      const entries = Array.isArray(detail.timeEntries) ? detail.timeEntries : []
      entries.forEach((entry) => {
        totalHours += Number(entry.hours) || 0
        allTimeEntries.push({
          ...entry,
          project_id: project.id,
          project_title: detail.title || project.title,
          client_name: detail.client_name || project.client_name,
          freelancer_name: detail.freelancer_name || project.freelancer_name,
        })
      })
    })

    allTimeEntries.sort((a, b) => {
      const aDate = String(a.work_date || '').slice(0, 10)
      const bDate = String(b.work_date || '').slice(0, 10)
      if (aDate !== bDate) return bDate.localeCompare(aDate)
      return (b.id || 0) - (a.id || 0)
    })

    const keyMilestones = sortKeyMilestones(allMilestones).slice(0, 4)
    const approvalPercent =
      allMilestones.length > 0
        ? Math.round((statusCounts.Approved / allMilestones.length) * 100)
        : null

    const partialErrorCount = Object.keys(detailErrorsById).length

    return {
      allMilestones,
      allTimeEntries,
      needsActionCount,
      milestonesTotalAmount,
      heldInEscrow,
      releasedTotal,
      unfundedTotal,
      totalHours,
      statusCounts,
      keyMilestones,
      approvalPercent,
      partialErrorCount,
    }
  }, [projects, detailsById, detailErrorsById, userRole])

  return {
    projects,
    detailsById,
    detailErrorsById,
    loading,
    refreshing,
    error,
    refreshWorkspace,
    refreshProject,
    ...aggregates,
  }
}
