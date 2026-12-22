import { useState } from 'react'
import { Package } from 'lucide-react'

export default function ProductThumb({ src, alt = '', className = 'size-12' }) {
  const [failedSrc, setFailedSrc] = useState(null)
  const failed = Boolean(src) && failedSrc === src

  if (!src || failed) {
    return (
      <span
        className={`flex shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-400 ${className}`}
      >
        <Package aria-hidden="true" className="size-1/2" />
      </span>
    )
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => setFailedSrc(src)}
      className={`shrink-0 rounded-xl bg-slate-100 object-cover ${className}`}
    />
  )
}
