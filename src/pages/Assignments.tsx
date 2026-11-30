import { AlarmClock, BookOpenCheck, CheckCircle2, ClipboardList } from 'lucide-react'
import { useState } from 'react'
import { AssignmentReader, AssignmentRow } from '../components/Assignments'
import { StatStrip } from '../components/CalendarParts'
import { SegmentTabs } from '../components/SegmentTabs'
import type { Material } from '../admin/types'
import { assignmentDone, assignmentState, myLearnerId, useLearnerAssignments } from '../lib/assignments'

type Tab = 'todo' | 'done'

/** Everything the training team assigned to the signed-in learner: what's left to read and what's done. */
export function Assignments() {
  const assigned = useLearnerAssignments()
  const me = myLearnerId()
  const todo = assigned.filter((m) => !assignmentDone(m, me))
  const done = assigned.filter((m) => assignmentDone(m, me))
  const overdue = todo.filter((m) => assignmentState(m, me) === 'Overdue').length
  const [tab, setTab] = useState<Tab>(todo.length || !done.length ? 'todo' : 'done')
  const [reading, setReading] = useState<Material | null>(null)
  const list = tab === 'todo' ? todo : done

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl leading-tight font-bold tracking-tight text-zinc-900">Assignments</h1>
        <p className="mt-1 text-sm text-zinc-500">Documents, videos and links your training team asked you to go through.</p>
      </div>

      <StatStrip
        items={[
          { icon: ClipboardList, label: 'To do', value: todo.length, tone: 'red' },
          { icon: AlarmClock, label: 'Overdue', value: overdue, tone: overdue ? 'red' : 'zinc' },
          { icon: CheckCircle2, label: 'Done', value: done.length, tone: 'green' },
        ]}
      />

      <div className="w-full rounded-2xl border border-zinc-200/80 bg-white p-2.5">
        <SegmentTabs
          label="Assignments"
          items={[
            { value: 'todo' as const, label: 'To do', badge: todo.length },
            { value: 'done' as const, label: 'Done', badge: done.length },
          ]}
          value={tab}
          onChange={setTab}
          className="w-full"
        />
      </div>

      {list.length ? (
        <div className="rounded-2xl border border-zinc-200/80 bg-white px-5 py-2">
          <div className="divide-y divide-zinc-100">
            {list.map((m) => (
              <AssignmentRow key={m.id} m={m} onOpen={setReading} />
            ))}
          </div>
        </div>
      ) : (
        <div className="grid place-items-center rounded-2xl border border-zinc-200/80 bg-white px-6 py-16 text-center">
          <span className="grid size-16 place-items-center rounded-2xl bg-brand-50 text-brand-600">
            <BookOpenCheck className="size-8" />
          </span>
          <p className="mt-4 text-lg font-bold text-zinc-900">{tab === 'todo' ? 'You’re all caught up' : 'Nothing finished yet'}</p>
          <p className="mt-1 max-w-sm text-sm text-zinc-500">
            {tab === 'todo' ? 'When your training team assigns you something to read or watch, it shows up here.' : 'Assignments you open (and acknowledge, when asked) move here.'}
          </p>
        </div>
      )}

      {reading && <AssignmentReader m={reading} onClose={() => setReading(null)} />}
    </div>
  )
}
