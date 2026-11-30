import { groupByExtraCategory } from '../../lib/extraCategories'
import { LATE_WINDOW_MINUTES } from '../../data/trainings'
import { lockedReasonOf, certificateChecks, formatDate, formatTime, isPassed, moduleOpen, modulesDone as requiredDone, nextModuleIndex, sessionStatus } from '../../lib/utils'
import type { Training, TrainingProgress } from '../../types'

export type ItemKind = 'session' | 'reading' | 'video' | 'assessment' | 'feedback' | 'certificate'
export type ItemState = 'done' | 'open' | 'locked'

export type OutlineItem = {
  id: string
  kind: ItemKind
  title: string
  meta: string
  state: ItemState
  /** Why a locked item can't be opened yet, e.g. "Finish “Account basics” first". */
  lockedReason?: string
  /** Module position for reading / video items. */
  moduleIndex?: number
}

export type OutlineSection = {
  id: string
  label: string
  title: string
  items: OutlineItem[]
  locked: boolean
}

export const ITEM_LABEL: Record<ItemKind, string> = {
  session: 'Live session',
  reading: 'Reading',
  video: 'Video',
  assessment: 'Graded assessment',
  feedback: 'Survey',
  certificate: 'Certificate',
}

/**
 * The learner's path through a training, grouped like a course outline:
 * live session, modules in order (TA-3.4), assessment, then feedback and certificate (D5, D6).
 */
export function buildOutline(t: Training, p?: TrainingProgress) {
  const next = nextModuleIndex(t, p)
  const modulesDone = requiredDone(t, p)
  const passed = isPassed(p)
  const { eligible, checks } = certificateChecks(t, p, LATE_WINDOW_MINUTES)
  const session = sessionStatus(t)

  // In-person sessions say where; online ones say Teams.
  const inPerson = t.venue !== 'ONLINE'
  const sessionLabel = inPerson ? 'In-person session' : 'Live session on Teams'
  const sessionItem: OutlineItem = {
    id: 'session',
    kind: 'session',
    title: session === 'Completed' ? `${sessionLabel} (held)` : sessionLabel,
    meta: `${formatDate(t.date, { weekday: 'short', month: 'short', day: 'numeric' })} • ${formatTime(t.startTime)}${inPerson && t.venue ? ` • ${t.venue}` : ''}`,
    state: p?.checkInAt ? 'done' : 'open',
  }

  const allModuleItems: OutlineItem[] = t.modules.map((m, i) => ({
    id: m.id,
    kind: m.kind === 'video' ? 'video' : 'reading',
    title: m.title,
    meta: `${m.skippable && !m.extra ? 'Optional • ' : ''}${m.kind === 'video' ? 'Video' : 'Reading'} • ${m.minutes} min`,
    state: p?.completedModules.includes(m.id) ? 'done' : moduleOpen(t, p, i) ? 'open' : 'locked',
    lockedReason: moduleOpen(t, p, i) ? undefined : lockedReasonOf(t, p, i),
    moduleIndex: i,
  }))
  const moduleItems = allModuleItems.filter((_, i) => !t.modules[i].extra)
  const extraItems = allModuleItems.filter((_, i) => t.modules[i].extra)

  const assessmentItem: OutlineItem = {
    id: 'assessment',
    kind: 'assessment',
    title: 'Final assessment',
    meta: `Graded assessment • ${t.quiz.length} questions`,
    state: passed ? 'done' : modulesDone ? 'open' : 'locked',
    lockedReason: modulesDone ? undefined : `Complete the required modules to unlock the assessment`,
  }

  const feedbackItem: OutlineItem = {
    id: 'feedback',
    kind: 'feedback',
    title: 'Training feedback',
    meta: 'Survey • 2 min',
    state: p?.feedback ? 'done' : modulesDone && passed ? 'open' : 'locked',
    lockedReason: modulesDone && passed ? undefined : 'Pass the assessment to share your feedback',
  }

  const missing = checks.filter((c) => !c.ok).map((c) => c.label.toLowerCase())
  const certificateItem: OutlineItem = {
    id: 'certificate',
    kind: 'certificate',
    title: 'Your certificate',
    meta: 'Certificate • Shareable',
    state: eligible ? 'done' : 'locked',
    lockedReason: eligible ? undefined : `Still needed: ${missing.join(', ')}`,
  }

  const sections: OutlineSection[] = [
    { id: 's-session', label: '', title: inPerson ? 'In-person session' : 'Live session', items: [sessionItem], locked: false },
    { id: 's-learn', label: '', title: 'Learn', items: moduleItems, locked: false },
    // Additional materials (outside the journey), one section per category the admin chose.
    ...groupByExtraCategory(extraItems, (it) => t.modules[it.moduleIndex!].extraCategory ?? 'Reference guides').map((g) => ({ id: `s-extra-${g.category}`, label: '', title: `Additional · ${g.category}`, items: g.items, locked: false })),
    { id: 's-assess', label: '', title: 'Assessment', items: [assessmentItem], locked: assessmentItem.state === 'locked' },
    { id: 's-wrap', label: '', title: 'Wrap up', items: [feedbackItem, certificateItem], locked: feedbackItem.state === 'locked' },
  ].map((s, i) => ({ ...s, label: `Section ${i + 1}` }))
  const items = sections.flatMap((s) => s.items)

  // Where "Continue" lands: an open live session first, then the next unfinished step.
  const currentId =
    session === 'Active' && !p?.checkInAt
      ? 'session'
      : !modulesDone
        ? (t.modules[next] ?? t.modules[0]).id
        : !passed
          ? 'assessment'
          : !p?.feedback
            ? 'feedback'
            : eligible
              ? 'certificate'
              : !p?.checkInAt
                ? 'session'
                : 'certificate'

  return {
    sections,
    items,
    currentId,
    doneCount: items.filter((i) => i.state === 'done').length,
    total: items.length,
  }
}

export type Outline = ReturnType<typeof buildOutline>

export const learnPath = (trainingId: string, itemId?: string) => `/trainings/${trainingId}/learn${itemId ? `/${itemId}` : ''}`
