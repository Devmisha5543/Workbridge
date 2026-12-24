import { useEffect, useState } from 'react'
import { apiFetchBlob } from '../api.js'
import { getInitials } from '../format.js'

export function UserAvatar({
  userId,
  name,
  hasAvatar,
  avatarUrl,
  version = 0,
  size = 'md',
}) {
  const resolvedUrl = hasAvatar && avatarUrl ? avatarUrl : null
  const [blobState, setBlobState] = useState({
    key: null,
    url: null,
  })

  const fetchKey = resolvedUrl ? `${userId}:${resolvedUrl}:${version}` : null

  useEffect(() => {
    if (!resolvedUrl || !fetchKey) return undefined

    let cancelled = false
    let objectUrl = null

    apiFetchBlob(resolvedUrl)
      .then((blob) => {
        if (cancelled) return
        objectUrl = URL.createObjectURL(blob)
        setBlobState({ key: fetchKey, url: objectUrl })
      })
      .catch(() => {
        if (cancelled) return
        setBlobState({ key: fetchKey, url: null })
      })

    return () => {
      cancelled = true
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl)
      }
    }
  }, [resolvedUrl, fetchKey])

  const sizeClass =
    size === 'sm' ? ' avatar-sm' : size === 'lg' ? ' avatar-lg' : ''
  const activeSrc = fetchKey && blobState.key === fetchKey ? blobState.url : null

  if (activeSrc) {
    return (
      <img
        src={activeSrc}
        alt={name ? `${name}'s avatar` : 'User avatar'}
        className={`avatar-circle avatar-img${sizeClass}`}
      />
    )
  }

  return (
    <span className={`avatar-circle${sizeClass}`} aria-hidden="true">
      {getInitials(name)}
    </span>
  )
}
