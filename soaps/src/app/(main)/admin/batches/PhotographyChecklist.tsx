'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { Camera, ArrowRight, CheckCircle2, RotateCcw, ChevronDown, ChevronRight } from 'lucide-react'
import { setBatchPhotoSkipped, setHeroPhotoReminderSkipped } from '@/app/actions/batch'

export interface BatchPhotoTask {
  id: string
  name: string
  status: string
  hasAiLabel: boolean
  photoSkipped: boolean
}

interface PhotographyChecklistProps {
  heroReminderSkipped: boolean
  batchTasks: BatchPhotoTask[]
}

export function PhotographyChecklist({
  heroReminderSkipped: initialHeroSkipped,
  batchTasks: initialBatchTasks,
}: PhotographyChecklistProps) {
  const [heroSkipped, setHeroSkipped] = useState(initialHeroSkipped)
  const [tasks, setTasks] = useState<BatchPhotoTask[]>(initialBatchTasks)
  const [showSkipped, setShowSkipped] = useState(false)
  const [pendingKey, setPendingKey] = useState<string | null>(null)
  const [, startTransition] = useTransition()

  const activeReady = tasks.filter((t) => t.status === 'READY' && !t.photoSkipped)
  const activeCuring = tasks.filter(
    (t) => (t.status === 'CURING' || t.status === 'STARTED') && !t.photoSkipped
  )
  const skippedBatches = tasks.filter((t) => t.photoSkipped)

  const activeCount = (heroSkipped ? 0 : 1) + activeReady.length + activeCuring.length
  const skippedCount = (heroSkipped ? 1 : 0) + skippedBatches.length

  const toggleHero = (skipped: boolean) => {
    setPendingKey('hero')
    setHeroSkipped(skipped)
    startTransition(async () => {
      const res = await setHeroPhotoReminderSkipped(skipped)
      if (!res.success) {
        setHeroSkipped(!skipped)
      }
      setPendingKey(null)
    })
  }

  const toggleBatch = (batchId: string, skipped: boolean) => {
    setPendingKey(batchId)
    setTasks((prev) =>
      prev.map((t) => (t.id === batchId ? { ...t, photoSkipped: skipped } : t))
    )
    startTransition(async () => {
      const res = await setBatchPhotoSkipped(batchId, skipped)
      if (!res.success) {
        setTasks((prev) =>
          prev.map((t) => (t.id === batchId ? { ...t, photoSkipped: !skipped } : t))
        )
      }
      setPendingKey(null)
    })
  }

  return (
    <section className="border border-border bg-card p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <Camera className="h-5 w-5 text-mineral-moss" />
          <h2 className="text-lg font-semibold tracking-tight text-foreground">
            Photography action items
          </h2>
        </div>
        <span className="text-xs text-muted-foreground tabular-nums">
          {activeCount === 0
            ? 'All optional items complete or skipped'
            : `${activeCount} open ${activeCount === 1 ? 'item' : 'items'} · optional`}
        </span>
      </div>

      <div className="divide-y divide-border border-t border-border text-sm">
        {/* Hero placeholder reminder */}
        {!heroSkipped && (
          <div className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="font-medium text-foreground">
                Replace landing page hero placeholder with real soap photography
              </p>
              <p className="text-xs text-muted-foreground mt-0.5">
                Currently using AI studio placeholders at{' '}
                <code className="text-foreground">public/images/hero-mineral.jpg</code> and{' '}
                <code className="text-foreground">public/images/soap-placeholder.jpg</code>.
              </p>
            </div>
            <div className="flex items-center gap-4 shrink-0">
              <Link
                href="/"
                className="text-xs font-medium text-mineral-moss hover:underline underline-offset-4 inline-flex items-center gap-1"
              >
                Preview landing page <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <button
                type="button"
                onClick={() => toggleHero(true)}
                disabled={pendingKey === 'hero'}
                className="text-xs text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50 cursor-pointer"
              >
                Skip
              </button>
            </div>
          </div>
        )}

        {/* Active ready batches */}
        {activeReady.map((batch) => (
          <div
            key={batch.id}
            className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div>
              <p className="font-medium text-foreground">
                Upload real soap photo for {batch.name}
              </p>
              <p className="text-xs text-muted-foreground mt-0.5">
                Ready batch · Currently showing{' '}
                {batch.hasAiLabel ? 'AI label artwork' : 'placeholder'} on the landing page
              </p>
            </div>
            <div className="flex items-center gap-4 shrink-0">
              <Link
                href={`/admin/batches/${batch.id}#soap-photo`}
                className="text-xs font-medium text-foreground underline underline-offset-4 decoration-border hover:text-mineral-moss hover:decoration-mineral-moss inline-flex items-center gap-1"
              >
                Upload photo <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <button
                type="button"
                onClick={() => toggleBatch(batch.id, true)}
                disabled={pendingKey === batch.id}
                className="text-xs text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50 cursor-pointer"
              >
                Skip
              </button>
            </div>
          </div>
        ))}

        {/* Active curing / started batches */}
        {activeCuring.map((batch) => (
          <div
            key={batch.id}
            className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div>
              <p className="font-medium text-foreground">
                Photograph {batch.name} once cut &amp; cured
              </p>
              <p className="text-xs text-muted-foreground mt-0.5">
                {batch.status === 'STARTED' ? 'Freshly poured' : 'On the curing rack'} · Optional until ready
              </p>
            </div>
            <div className="flex items-center gap-4 shrink-0">
              <Link
                href={`/admin/batches/${batch.id}#soap-photo`}
                className="text-xs font-medium text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
              >
                Upload photo <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <button
                type="button"
                onClick={() => toggleBatch(batch.id, true)}
                disabled={pendingKey === batch.id}
                className="text-xs text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50 cursor-pointer"
              >
                Skip
              </button>
            </div>
          </div>
        ))}

        {/* All clear */}
        {activeCount === 0 && (
          <div className="py-3.5 flex items-center gap-2 text-mineral-moss">
            <CheckCircle2 className="h-4 w-4" />
            <span className="text-xs font-medium">
              No open photography action items right now.
            </span>
          </div>
        )}
      </div>

      {/* Collapsible skipped items so anything can be restored later */}
      {skippedCount > 0 && (
        <div className="border-t border-border pt-3">
          <button
            type="button"
            onClick={() => setShowSkipped((prev) => !prev)}
            className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors cursor-pointer tabular-nums"
          >
            {showSkipped ? (
              <ChevronDown className="h-3.5 w-3.5" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5" />
            )}
            Skipped ({skippedCount})
          </button>

          {showSkipped && (
            <div className="mt-3 divide-y divide-border border-t border-border text-xs">
              {heroSkipped && (
                <div className="py-2.5 flex items-center justify-between gap-4 text-muted-foreground">
                  <span>Replace landing page hero placeholder</span>
                  <button
                    type="button"
                    onClick={() => toggleHero(false)}
                    disabled={pendingKey === 'hero'}
                    className="inline-flex items-center gap-1 text-foreground hover:text-mineral-moss transition-colors disabled:opacity-50 cursor-pointer shrink-0"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Restore
                  </button>
                </div>
              )}
              {skippedBatches.map((batch) => (
                <div
                  key={batch.id}
                  className="py-2.5 flex items-center justify-between gap-4 text-muted-foreground"
                >
                  <span>{batch.name}</span>
                  <button
                    type="button"
                    onClick={() => toggleBatch(batch.id, false)}
                    disabled={pendingKey === batch.id}
                    className="inline-flex items-center gap-1 text-foreground hover:text-mineral-moss transition-colors disabled:opacity-50 cursor-pointer shrink-0"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Restore
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  )
}
