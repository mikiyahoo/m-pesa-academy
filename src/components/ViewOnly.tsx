import { LoaderCircle } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { cn } from '../lib/utils'

/**
 * View-only wrapper for previews: while it is on screen, saving (Ctrl/Cmd+S), printing (Ctrl/Cmd+P and
 * the browser's print menu), right-click, dragging and copying are blocked.
 */
export function ViewOnly({ children, className }: { children: ReactNode; className?: string }) {
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase()
      if ((e.ctrlKey || e.metaKey) && (k === 's' || k === 'p')) {
        e.preventDefault()
        e.stopPropagation()
      }
    }
    window.addEventListener('keydown', keys, true)
    document.body.classList.add('view-only-open')
    return () => {
      window.removeEventListener('keydown', keys, true)
      // Another preview may still be open.
      if (!document.querySelector('[data-view-only]')) document.body.classList.remove('view-only-open')
    }
  }, [])
  const block = (e: { preventDefault: () => void }) => e.preventDefault()
  return (
    <div data-view-only onContextMenu={block} onDragStart={block} onCopy={block} className={cn('select-none', className)}>
      {children}
    </div>
  )
}

/** A PDF drawn page by page onto the page itself, so the browser's PDF toolbar (download, print) never appears. */
export function PdfPages({ url, title }: { url: string; title: string }) {
  const box = useRef<HTMLDivElement>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')

  useEffect(() => {
    let cancelled = false
    const holder = box.current
    if (!holder) return
    holder.replaceChildren()
    setState('loading')
    void (async () => {
      try {
        const [pdfjs, worker] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')])
        pdfjs.GlobalWorkerOptions.workerSrc = worker.default
        const doc = await pdfjs.getDocument(url).promise
        const width = holder.clientWidth || 800
        for (let n = 1; n <= doc.numPages; n++) {
          if (cancelled) return
          const page = await doc.getPage(n)
          const base = page.getViewport({ scale: 1 })
          const ratio = window.devicePixelRatio || 1
          const viewport = page.getViewport({ scale: (width / base.width) * ratio })
          const canvas = document.createElement('canvas')
          canvas.width = viewport.width
          canvas.height = viewport.height
          canvas.className = 'block w-full bg-white shadow-sm'
          canvas.setAttribute('aria-label', `${title}, page ${n} of ${doc.numPages}`)
          canvas.setAttribute('role', 'img')
          await page.render({ canvasContext: canvas.getContext('2d')!, viewport }).promise
          if (cancelled) return
          holder.appendChild(canvas)
          if (n === 1) setState('ready')
        }
      } catch {
        if (!cancelled) setState('error')
      }
    })()
    return () => {
      cancelled = true
    }
  }, [url, title])

  return (
    <div className="max-h-[65vh] overflow-auto bg-zinc-100 p-3 sm:p-4">
      {state === 'loading' && (
        <div className="grid h-48 place-items-center text-sm text-zinc-500">
          <span className="flex items-center gap-2">
            <LoaderCircle className="size-4 animate-spin" /> Loading document…
          </span>
        </div>
      )}
      {state === 'error' && <p className="p-5 text-sm text-zinc-600">This document could not be displayed.</p>}
      <div ref={box} className="mx-auto max-w-3xl space-y-3" />
    </div>
  )
}
