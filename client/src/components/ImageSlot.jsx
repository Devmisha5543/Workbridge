import { useState } from 'react'

export function ImageSlot({
  src,
  alt,
  filename,
  aspect = '16 / 10',
  eager = false,
  className = '',
}) {
  const [loaded, setLoaded] = useState(false)
  const [failed, setFailed] = useState(false)

  return (
    <div
      className={`image-slot${loaded && !failed ? ' is-loaded' : ''}${
        className ? ` ${className}` : ''
      }`}
      style={{ aspectRatio: aspect }}
    >
      {!failed ? (
        <img
          src={src}
          alt={alt}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          className="image-slot-img"
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
        />
      ) : null}

      {!loaded || failed ? (
        <div className="image-slot-placeholder" aria-hidden={!failed}>
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <rect x="3" y="4.5" width="18" height="15" rx="2.5" />
            <circle cx="8.5" cy="9.5" r="1.5" />
            <path d="M21 15.5L16.2 10.7C15.8 10.3 15.2 10.3 14.8 10.7L9 16.5" />
          </svg>
          <span className="image-slot-label">Image slot</span>
          <code className="image-slot-filename">{filename}</code>
        </div>
      ) : null}
    </div>
  )
}
