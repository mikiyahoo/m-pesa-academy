import { AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight, ClipboardList, Copy, FileQuestion, FileSpreadsheet, FileText, FileUp, Library, ListChecks, MessageSquare, Pencil, Plus, Settings2, Sparkles, Star, Trash2, Wand2 } from 'lucide-react'
import { Wizard, WizardCard } from '../Wizard'
import { useMemo, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { useFeedback } from '../../components/Feedback'
import { cn } from '../../lib/utils'
import { canDelete } from '../permissions'
import { useScope } from '../scope'
import { uid, useAdmin } from '../store'
import { feedbackAverage, responseAverage } from '../insights'
import type { Assessment, AssessmentKind, AssessmentQuestion, AssessmentSubmission, FeedbackForm, FeedbackQuestionType, QuestionBankItem } from '../types'
import { Avatar, Badge, Button, Card, CardTitle, downloadCsv, Empty, Field, Input, Modal, PageHeader, Pager, Select, StatCard, Table, TabBar, Tabs, Textarea } from '../ui'
import { ImportQuestionsModal } from '../ImportQuestionsModal'
import { BulkQuestionsModal } from '../BulkQuestionsModal'
import { QUESTION_TYPE_OPTIONS, QuestionModal } from '../QuestionModal'
import { ImportFeedbackModal } from '../ImportFeedbackModal'
import type { ParsedFeedbackQuestion } from '../ImportFeedbackModal'
import { autoGradeSubmission, scoreDescriptiveAnswer } from '../../lib/aiGrading'
import { exportXlsx } from '../reports/export'

function Stars({ value }: { value: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${value.toFixed(1)} out of 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} className={cn('size-3.5', i <= Math.round(value) ? 'fill-amber-400 text-amber-400' : 'text-zinc-300')} />
      ))}
    </span>
  )
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0)

/* -------------------------------- Feedback forms ------------------------------ */

const FEEDBACK_TYPES: { value: FeedbackQuestionType; label: string; hint: string }[] = [
  { value: 'likert', label: '5-point scale', hint: 'Strongly disagree → Strongly agree' },
  { value: 'yesno', label: 'Yes / No', hint: 'Single choice' },
  { value: 'open', label: 'Open comment', hint: 'Free text' },
]
const typeLabel = (t: FeedbackQuestionType) => FEEDBACK_TYPES.find((x) => x.value === t)!.label

type DraftQuestion = { question: string; type: FeedbackQuestionType }

function FeedbackBankPicker({ onAdd, onClose }: { onAdd: (q: DraftQuestion[]) => void; onClose: () => void }) {
  const { data } = useAdmin()
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const cats = [...new Set(data.feedbackBank.map((q) => q.category))]
  return (
    <Modal
      open
      onClose={onClose}
      title="Add from feedback bank"
      description="Selected questions are copied into the form."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            disabled={!picked.size}
            onClick={() => {
              onAdd(data.feedbackBank.filter((q) => picked.has(q.id)).map((q) => ({ question: q.question, type: q.type })))
              onClose()
            }}
          >
            Add {picked.size || ''} question{picked.size === 1 ? '' : 's'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {cats.map((c) => (
          <div key={c}>
            <p className="mb-1.5 text-xs font-semibold tracking-wide text-zinc-500 uppercase">{c}</p>
            <ul className="space-y-1.5">
              {data.feedbackBank
                .filter((q) => q.category === c)
                .map((q) => (
                  <li key={q.id}>
                    <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-zinc-200 px-3 py-2 text-sm hover:bg-zinc-50">
                      <input
                        type="checkbox"
                        checked={picked.has(q.id)}
                        onChange={() => setPicked((s) => {
                          const n = new Set(s)
                          if (n.has(q.id)) n.delete(q.id)
                          else n.add(q.id)
                          return n
                        })}
                        className="size-4 accent-brand-600"
                      />
                      <span className="flex-1 text-zinc-800">{q.question}</span>
                      <Badge>{typeLabel(q.type)}</Badge>
                    </label>
                  </li>
                ))}
            </ul>
          </div>
        ))}
      </div>
    </Modal>
  )
}

/** Feedback form editor (F03): question types, bank questions, and the training types this form is the template for. */
function FormModal({ form, onClose }: { form?: FeedbackForm; onClose: () => void }) {
  const { data, update } = useAdmin()
  const [title, setTitle] = useState(form?.title ?? '')
  const [questions, setQuestions] = useState<DraftQuestion[]>(form ? form.questions.map((q, i) => ({ question: q, type: form.questionTypes?.[i] ?? 'likert' })) : [{ question: '', type: 'likert' }])
  const [types, setTypes] = useState<string[]>(form?.trainingTypeIds ?? [])
  const [bank, setBank] = useState(false)
  const [importFile, setImportFile] = useState(false)
  const valid = title.trim() && questions.some((q) => q.question.trim())
  const setQ = (i: number, patch: Partial<DraftQuestion>) => setQuestions(questions.map((x, j) => (j === i ? { ...x, ...patch } : x)))
  const move = (i: number, by: number) => {
    const j = i + by
    if (j < 0 || j >= questions.length) return
    const next = [...questions]
    ;[next[i], next[j]] = [next[j], next[i]]
    setQuestions(next)
  }

  const save = () => {
    const kept = questions.filter((q) => q.question.trim())
    const next: FeedbackForm = { id: form?.id ?? uid('ff'), title: title.trim(), questions: kept.map((q) => q.question.trim()), questionTypes: kept.map((q) => q.type), trainingTypeIds: types }
    const names = (ids: string[]) => ids.map((id) => data.trainingTypes.find((t) => t.id === id)?.name ?? id).join(', ') || '—'
    update(
      (d) => ({
        ...d,
        // One template per training type: claiming a type here releases it from other forms.
        feedbackForms: (form ? d.feedbackForms.map((f) => (f.id === form.id ? next : f)) : [...d.feedbackForms, next]).map((f) =>
          f.id === next.id ? f : { ...f, trainingTypeIds: f.trainingTypeIds?.filter((id) => !types.includes(id)) },
        ),
      }),
      {
        action: form ? 'Updated feedback form' : 'Created feedback form',
        target: next.title,
        changes: form
          ? [
              { field: 'Title', from: form.title, to: next.title },
              { field: 'Questions', from: String(form.questions.length), to: String(next.questions.length) },
              { field: 'Template for', from: names(form.trainingTypeIds ?? []), to: names(types) },
            ]
          : undefined,
      },
    )
    onClose()
  }

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={form ? 'Edit feedback form' : 'New feedback form'}
      description="Mix 5-point scale, Yes/No and open questions. Learners also get an optional comment box."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!valid} onClick={save}>
            Save form
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <Field label="Title">
          <Input value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
        </Field>
        <div>
          <p className="mb-1.5 text-sm font-medium text-zinc-700">Questions</p>
          <ol className="space-y-2">
            {questions.map((q, i) => (
              <li key={i} className="flex flex-col gap-2 rounded-xl border border-zinc-200 p-2.5 sm:flex-row sm:items-center">
                <span className="hidden w-5 text-center text-xs font-semibold text-zinc-400 sm:block">{i + 1}</span>
                <Input value={q.question} onChange={(e) => setQ(i, { question: e.target.value })} placeholder={`Question ${i + 1}`} className="flex-1" />
                <div className="flex items-center gap-1">
                  <Select value={q.type} onChange={(e) => setQ(i, { type: e.target.value as FeedbackQuestionType })} aria-label="Question type" className="w-40!">
                    {FEEDBACK_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </Select>
                  <Button size="sm" variant="ghost" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up">
                    ↑
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => move(i, 1)} disabled={i === questions.length - 1} aria-label="Move down">
                    ↓
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setQuestions(questions.filter((_, j) => j !== i))} disabled={questions.length === 1} aria-label="Remove question">
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              </li>
            ))}
          </ol>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button size="sm" variant="ghost" onClick={() => setQuestions([...questions, { question: '', type: 'likert' }])}>
              <Plus className="size-3.5" /> Add question
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setBank(true)}>
              <ClipboardList className="size-3.5" /> Add from bank
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setImportFile(true)}>
              <FileUp className="size-3.5" /> Import from file
            </Button>
          </div>
        </div>
        <div>
          <p className="mb-1.5 text-sm font-medium text-zinc-700">Template for training types</p>
          <p className="mb-2 text-xs text-zinc-500">New sessions of these types use this form automatically.</p>
          <div className="flex flex-wrap gap-2">
            {data.trainingTypes.map((tt) => {
              const on = types.includes(tt.id)
              const other = data.feedbackForms.find((f) => f.id !== form?.id && f.trainingTypeIds?.includes(tt.id))
              return (
                <button
                  key={tt.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setTypes(on ? types.filter((x) => x !== tt.id) : [...types, tt.id])}
                  className={cn('rounded-xl border px-3 py-1.5 text-xs font-medium transition', on ? 'border-brand-600 bg-brand-600 text-white' : 'border-zinc-200 text-zinc-700 hover:bg-zinc-50')}
                >
                  {tt.name}
                  {other && !on && <span className="ml-1 text-zinc-400">({other.title})</span>}
                </button>
              )
            })}
          </div>
        </div>
      </div>
      {bank && <FeedbackBankPicker onClose={() => setBank(false)} onAdd={(qs) => setQuestions([...questions.filter((q) => q.question.trim()), ...qs])} />}
      {importFile && (
        <ImportFeedbackModal
          open
          onClose={() => setImportFile(false)}
          existingCount={questions.filter((q) => q.question.trim()).length}
          onImport={(imported: ParsedFeedbackQuestion[], mode) => {
            const mapped: DraftQuestion[] = imported.map((q) => ({ question: q.question, type: q.type }))
            setQuestions(mode === 'replace' ? mapped : [...questions.filter((q) => q.question.trim()), ...mapped])
          }}
        />
      )}
    </Modal>
  )
}

function FeedbackBank() {
  const { data, update } = useAdmin()
  const scope = useScope()
  const allowDelete = canDelete(data, scope.role)
  const [question, setQuestion] = useState('')
  const [category, setCategory] = useState('Content')
  const [type, setType] = useState<FeedbackQuestionType>('likert')
  const cats = [...new Set(data.feedbackBank.map((q) => q.category))]
  return (
    <>
      <Card className="mb-4">
        <CardTitle>Add a question</CardTitle>
        <div className="grid gap-2 sm:grid-cols-[1fr_160px_160px_auto]">
          <Input value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="e.g. The examples matched real customer situations." />
          <Input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Category" list="fb-cats" aria-label="Category" />
          <datalist id="fb-cats">
            {cats.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
          <Select value={type} onChange={(e) => setType(e.target.value as FeedbackQuestionType)} aria-label="Type">
            {FEEDBACK_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </Select>
          <Button
            variant="primary"
            disabled={!question.trim() || !category.trim()}
            onClick={() => {
              update((d) => ({ ...d, feedbackBank: [...d.feedbackBank, { id: uid('fb'), category: category.trim(), question: question.trim(), type }] }), { action: 'Added feedback bank question', target: question.trim() })
              setQuestion('')
            }}
          >
            Add
          </Button>
        </div>
      </Card>
      <Table head={['Question', 'Category', 'Type', '']} minWidth={640}>
        {data.feedbackBank.map((q) => (
          <tr key={q.id}>
            <td className="px-4 py-3 text-zinc-800">{q.question}</td>
            <td className="px-4 py-3">
              <Badge tone="blue">{q.category}</Badge>
            </td>
            <td className="px-4 py-3 text-zinc-600">{typeLabel(q.type)}</td>
            <td className="px-4 py-3 text-right">
              {allowDelete && (
                <Button size="sm" variant="ghost" aria-label="Delete" onClick={() => update((d) => ({ ...d, feedbackBank: d.feedbackBank.filter((x) => x.id !== q.id) }), { action: 'Deleted feedback bank question', target: q.question })}>
                  <Trash2 className="size-3.5" />
                </Button>
              )}
            </td>
          </tr>
        ))}
      </Table>
    </>
  )
}

export function AdminFeedbackForms() {
  const { data } = useAdmin()
  // "?new=1" (from "+" beside Feedback form in the schedule form) opens the new-form editor straight away.
  const [editing, setEditing] = useState<FeedbackForm | 'new' | null>(() => (new URLSearchParams(window.location.search).get('new') ? 'new' : null))
  const [tab, setTab] = useState<'forms' | 'bank'>('forms')
  return (
    <>
      <PageHeader
        title="Feedback Forms"
        description="Forms, a reusable question bank and the template used for each training type."
      />
      <TabBar>
        <Tabs value={tab} onChange={setTab} items={[{ value: 'forms', label: 'Forms', count: data.feedbackForms.length }, { value: 'bank', label: 'Question bank', count: data.feedbackBank.length }]} />
        {tab === 'forms' && <Button variant="primary" onClick={() => setEditing('new')}><Plus className="size-4" /> New form</Button>}
      </TabBar>
      {tab === 'bank' ? (
        <FeedbackBank />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {data.feedbackForms.map((f) => {
            const responses = data.feedbackResponses.filter((r) => r.formId === f.id)
            const score = feedbackAverage(data, responses) ?? 0
            return (
              <Card key={f.id}>
                <div className="flex items-start justify-between gap-3">
                  <span className="grid size-10 place-items-center rounded-xl bg-brand-50 text-brand-600">
                    <MessageSquare className="size-5" />
                  </span>
                  <Button size="sm" variant="ghost" onClick={() => setEditing(f)}>
                    Edit
                  </Button>
                </div>
                <h3 className="mt-3 font-bold text-zinc-900">{f.title}</h3>
                <p className="mt-0.5 text-xs text-zinc-500">
                  Template for: {f.trainingTypeIds?.length ? f.trainingTypeIds.map((id) => data.trainingTypes.find((t) => t.id === id)?.name ?? id).join(', ') : 'no training type'}
                </p>
                <ol className="mt-3 space-y-1.5 text-sm text-zinc-600">
                  {f.questions.map((q, i) => (
                    <li key={q} className="flex items-start gap-2">
                      <span className="w-4 shrink-0 text-xs text-zinc-400">{i + 1}.</span>
                      <span className="flex-1">{q}</span>
                      <Badge>{typeLabel(f.questionTypes?.[i] ?? 'likert')}</Badge>
                    </li>
                  ))}
                </ol>
                <div className="mt-4 flex items-center gap-3 border-t border-zinc-100 pt-3 text-xs text-zinc-500">
                  <Stars value={score} /> {score ? score.toFixed(1) : '—'} · {responses.length} responses
                </div>
              </Card>
            )
          })}
        </div>
      )}
      {editing && <FormModal form={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
    </>
  )
}

/* ------------------------------ Feedback responses ---------------------------- */

export function AdminFeedbackResponses() {
  const { data } = useAdmin()
  const [params, setParams] = useSearchParams()
  const [commentPage, setCommentPage] = useState(0)
  const trainingId = params.get('training') ?? ''
  const responses = data.feedbackResponses.filter((r) => !trainingId || r.trainingId === trainingId)
  const commentPageSize = 6
  const commentPageCount = Math.max(1, Math.ceil(responses.length / commentPageSize))
  const safeCommentPage = Math.min(commentPage, commentPageCount - 1)
  const pageResponses = responses.slice(safeCommentPage * commentPageSize, (safeCommentPage + 1) * commentPageSize)
  const trainingsWithResponses = data.trainings.filter((t) => data.feedbackResponses.some((r) => r.trainingId === t.id))
  const formOf = (id: string) => data.feedbackForms.find((f) => f.id === id)
  const likertOf = (r: (typeof responses)[number]) => r.ratings.filter((_, i) => (formOf(r.formId)?.questionTypes?.[i] ?? 'likert') === 'likert')

  // Per-question results only make sense for a single form.
  const formIds = [...new Set(responses.map((r) => r.formId))]
  const form = formIds.length === 1 ? formOf(formIds[0]) : undefined
  const overall = feedbackAverage(data, responses) ?? 0
  const allLikert = responses.flatMap(likertOf)
  const distribution = [5, 4, 3, 2, 1].map((n) => ({ n, count: allLikert.filter((x) => x === n).length }))
  const totalRatings = Math.max(1, distribution.reduce((s, d) => s + d.count, 0))
  const answersFor = (r: (typeof responses)[number]) => [r.comment, ...Object.values(r.texts ?? {})].filter(Boolean)

  return (
    <>
      <PageHeader
        title="Feedback Responses"
        description="What participants said about their trainings."
        actions={
          <Button
            onClick={() =>
              downloadCsv(
                'feedback.csv',
                ['Training', 'Participant', 'Average rating', 'Answers', 'Comment', 'Date'],
                responses.map((r) => [
                  data.trainings.find((t) => t.id === r.trainingId)?.name ?? '',
                  data.people.find((p) => p.id === r.participantId)?.name ?? '',
                  responseAverage(r, formOf(r.formId))?.toFixed(1) ?? '',
                  (formOf(r.formId)?.questions ?? []).map((q, i) => {
                    const t = formOf(r.formId)?.questionTypes?.[i] ?? 'likert'
                    return q + ': ' + (t === 'open' ? (r.texts?.[i] ?? '') : t === 'yesno' ? (r.ratings[i] ? 'Yes' : 'No') : r.ratings[i])
                  }).join(' | '),
                  r.comment,
                  r.submittedAt,
                ]),
              )
            }
          >
            Export CSV
          </Button>
        }
      />
      <div className="mb-5 max-w-md">
        <Select value={trainingId} onChange={(e) => { setCommentPage(0); setParams(e.target.value ? { training: e.target.value } : {}) }}>
          <option value="">All trainings</option>
          {trainingsWithResponses.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </Select>
      </div>

      {responses.length ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
          <div className="space-y-5">
            <Card>
              <p className="text-sm text-zinc-500">Average rating</p>
              <p className="mt-1 flex items-center gap-3 text-4xl font-bold text-zinc-900">
                {overall.toFixed(1)} <Stars value={overall} />
              </p>
              <p className="mt-1 text-xs text-zinc-500">{responses.length} responses · scale questions only</p>
              <div className="mt-4 space-y-1.5">
                {distribution.map((d) => (
                  <div key={d.n} className="flex items-center gap-2 text-xs text-zinc-600">
                    <span className="w-3">{d.n}</span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-zinc-100">
                      <div className="h-full rounded-full bg-amber-400" style={{ width: `${(d.count / totalRatings) * 100}%` }} />
                    </div>
                    <span className="w-8 text-right">{d.count}</span>
                  </div>
                ))}
              </div>
            </Card>
            {form && (
              <Card>
                <CardTitle>By question</CardTitle>
                <ul className="space-y-3">
                  {form.questions.map((q, i) => {
                    const type = form.questionTypes?.[i] ?? 'likert'
                    if (type === 'open') {
                      const n = responses.filter((r) => r.texts?.[i]).length
                      return (
                        <li key={q} className="flex justify-between gap-3 text-sm">
                          <span className="text-zinc-700">{q}</span>
                          <span className="text-xs text-zinc-500">{n} answers</span>
                        </li>
                      )
                    }
                    const vals = responses.map((r) => r.ratings[i]).filter((x) => x !== undefined)
                    const v = type === 'yesno' ? (vals.length ? (vals.filter((x) => x === 1).length / vals.length) * 100 : 0) : avg(vals)
                    return (
                      <li key={q}>
                        <div className="flex justify-between gap-3 text-sm">
                          <span className="text-zinc-700">{q}</span>
                          <span className="font-semibold text-zinc-900">{type === 'yesno' ? `${Math.round(v)}% yes` : v.toFixed(1)}</span>
                        </div>
                        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-zinc-100">
                          <div className={cn('h-full rounded-full', type === 'yesno' ? 'bg-mpesa-500' : 'bg-brand-600')} style={{ width: `${type === 'yesno' ? v : (v / 5) * 100}%` }} />
                        </div>
                      </li>
                    )
                  })}
                </ul>
              </Card>
            )}
          </div>
          <Card className="lg:flex lg:h-[min(74vh,48rem)] lg:min-h-[32rem] lg:flex-col">
            <CardTitle>Comments</CardTitle>
            <ul className="divide-y divide-zinc-100 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
              {pageResponses.map((r) => {
                const p = data.people.find((x) => x.id === r.participantId)
                const t = data.trainings.find((x) => x.id === r.trainingId)
                const texts = answersFor(r)
                return (
                  <li key={r.id} className="flex gap-3 py-3">
                    <Avatar name={p?.name ?? '?'} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-medium text-zinc-900">{p?.name}</span>
                        <Stars value={responseAverage(r, formOf(r.formId)) ?? 0} />
                      </div>
                      {texts.length ? (
                        texts.map((x) => (
                          <p key={x} className="mt-0.5 text-sm text-zinc-700">
                            {x}
                          </p>
                        ))
                      ) : (
                        <p className="mt-0.5 text-sm text-zinc-400 italic">No comment</p>
                      )}
                      {!trainingId && <p className="mt-0.5 truncate text-xs text-zinc-500">{t?.name}</p>}
                    </div>
                  </li>
                )
              })}
            </ul>
            <div className="mt-auto -mx-5 -mb-5 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-100 bg-zinc-50/40 px-5 py-3">
              <span className="text-xs text-zinc-500">
                Showing {safeCommentPage * commentPageSize + 1}–{Math.min((safeCommentPage + 1) * commentPageSize, responses.length)} of {responses.length} responses
              </span>
              <div className="flex items-center gap-2">
                <Button size="sm" aria-label="Previous page of comments" disabled={safeCommentPage === 0} onClick={() => setCommentPage(safeCommentPage - 1)}>
                  <ChevronLeft className="size-3.5" />
                </Button>
                <span className="whitespace-nowrap text-xs text-zinc-500">Page {safeCommentPage + 1} of {commentPageCount}</span>
                <Button size="sm" aria-label="Next page of comments" disabled={safeCommentPage >= commentPageCount - 1} onClick={() => setCommentPage(safeCommentPage + 1)}>
                  <ChevronRight className="size-3.5" />
                </Button>
              </div>
            </div>
          </Card>
        </div>
      ) : (
        <Card>
          <Empty icon={MessageSquare} title="No responses yet" text="Responses appear once participants submit feedback." />
        </Card>
      )}
    </>
  )
}

/* --------------------------------- Assessments -------------------------------- */

const QUESTION_TYPES = QUESTION_TYPE_OPTIONS

/** "Category › Sub-category" for a question, or nothing. */
const categoryLabel = (q: { category?: string; subcategory?: string }) => (q.category ? `${q.category}${q.subcategory ? ` › ${q.subcategory}` : ''}` : '')

function BankPicker({ onAdd, onClose }: { onAdd: (q: AssessmentQuestion) => void; onClose: () => void }) {
  const { data } = useAdmin()
  const [cat, setCat] = useState('ALL')
  const cats = ['ALL', ...new Set(data.questionBank.map((q) => q.category))]
  const rows = data.questionBank.filter((q) => cat === 'ALL' || q.category === cat)
  return (
    <Modal open onClose={onClose} title="Add from question bank" description="Bank questions are copied into the assessment." wide>
      <div className="mb-3 max-w-xs">
        <Select value={cat} onChange={(e) => setCat(e.target.value)}>
          {cats.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </Select>
      </div>
      <div className="max-h-96 space-y-2 overflow-y-auto">
        {rows.map((q) => (
          <div key={q.id} className="flex items-start gap-3 rounded-xl border border-zinc-200 p-3">
            <div className="min-w-0 flex-1">
              <p className="text-sm text-zinc-900">{q.question}</p>
              <p className="mt-0.5 text-xs text-zinc-500">
                <Badge tone="blue">{categoryLabel(q)}</Badge> {QUESTION_TYPES.find((t) => t.value === q.type)?.label} · weight {q.weight}
              </p>
            </div>
            <Button size="sm" variant="ghost" onClick={() => onAdd({ ...q, id: uid('q') })}>
              <Plus className="size-3.5" /> Add
            </Button>
          </div>
        ))}
        {rows.length === 0 && <Empty compact icon={FileQuestion} title="No questions in this category" />}
      </div>
    </Modal>
  )
}

function AssessmentModal({ kind, assessment, onClose }: { kind: AssessmentKind; assessment?: Assessment; onClose: () => void }) {
  const { update } = useAdmin()
  const { toast } = useFeedback()
  const [title, setTitle] = useState(assessment?.title ?? '')
  const [passMark, setPassMark] = useState(String(assessment?.passMark ?? (kind === 'POST' ? 70 : 0)))
  const [topic, setTopic] = useState(assessment?.topic ?? '')
  const [mandatory, setMandatory] = useState(assessment?.mandatory ?? kind === 'POST')
  const [deadline, setDeadline] = useState(assessment?.deadline ?? '')
  const [lockAfterDeadline, setLockAfterDeadline] = useState(assessment?.lockAfterDeadline ?? false)
  const [timeLimitMinutes, setTimeLimitMinutes] = useState(String(assessment?.timeLimitMinutes ?? ''))
  const [timerScope, setTimerScope] = useState<'test' | 'question'>(assessment?.timerScope ?? 'test')
  const [maxAttempts, setMaxAttempts] = useState(String(assessment?.maxAttempts ?? ''))
  const [shuffle, setShuffle] = useState(assessment?.shuffle ?? false)
  const [grading, setGrading] = useState<'score' | 'passfail'>(assessment?.grading ?? 'score')
  const [questions, setQuestions] = useState<AssessmentQuestion[]>(
    assessment?.questions ?? [],
  )
  const [bankOpen, setBankOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [bulkOpen, setBulkOpen] = useState(false)
  const [editingQuestion, setEditingQuestion] = useState<AssessmentQuestion | 'new' | null>(null)
  const saveQuestion = (q: AssessmentQuestion) => setQuestions((qs) => (qs.some((x) => x.id === q.id) ? qs.map((x) => (x.id === q.id ? q : x)) : [...qs, q]))
  const moveQuestion = (i: number, by: -1 | 1) =>
    setQuestions((qs) => {
      const next = [...qs]
      ;[next[i], next[i + by]] = [next[i + by], next[i]]
      return next
    })

  const handleImport = (importedQuestions: AssessmentQuestion[], mode: 'append' | 'replace') => {
    if (mode === 'replace') {
      setQuestions(importedQuestions)
    } else {
      const isSingleBlank =
        questions.length === 1 && !questions[0].question.trim() && (questions[0].options ?? []).every((o) => !o.trim())
      if (isSingleBlank) {
        setQuestions(importedQuestions)
      } else {
        setQuestions([...questions, ...importedQuestions])
      }
    }
    toast(`Imported ${importedQuestions.length} questions`)
  }

  const valid =
    title.trim() &&
    questions.length > 0 &&
    questions.every((q) => q.question.trim() && q.weight > 0 && (q.type !== 'mcq' || (q.options ?? []).filter((o) => o.trim()).length >= 2) && (q.type !== 'mcq' || q.answer !== undefined))

  const save = () => {
    const next: Assessment = {
      id: assessment?.id ?? uid('a'),
      title: title.trim(),
      kind,
      passMark: Number(passMark) || 0,
      mandatory,
      deadline: deadline || undefined,
      timeLimitMinutes: timeLimitMinutes ? Number(timeLimitMinutes) : undefined,
      timerScope,
      maxAttempts: maxAttempts ? Number(maxAttempts) : undefined,
      shuffle,
      lockAfterDeadline,
      grading,
      topic: topic.trim() || undefined,
      templateOf: assessment?.templateOf,
      questions,
    }
    update((d) => ({ ...d, assessments: assessment ? d.assessments.map((a) => (a.id === assessment.id ? next : a)) : [...d.assessments, next] }), {
      action: assessment ? 'Updated assessment' : 'Created assessment',
      target: next.title,
      changes: assessment
        ? [
            { field: 'Pass mark', from: String(assessment.passMark), to: String(next.passMark) },
            { field: 'Time limit (min)', from: String(assessment.timeLimitMinutes ?? '—'), to: String(next.timeLimitMinutes ?? '—') },
            { field: 'Max attempts', from: String(assessment.maxAttempts ?? '—'), to: String(next.maxAttempts ?? '—') },
            { field: 'Deadline', from: assessment.deadline ?? '—', to: next.deadline ?? '—' },
            { field: 'Shuffle', from: String(assessment.shuffle), to: String(next.shuffle) },
            { field: 'Questions', from: String(assessment.questions.length), to: String(next.questions.length) },
          ]
        : undefined,
    })
    toast('Assessment saved')
    onClose()
  }

  const [step, setStep] = useState<'details' | 'settings' | 'questions' | 'review'>('details')
  const questionProblems = questions.filter((q) => !(q.question.trim() && q.weight > 0 && (q.type !== 'mcq' || ((q.options ?? []).filter((o) => o.trim()).length >= 2 && q.answer !== undefined)))).length
  const kindLabel = kind === 'PRE' ? 'Pre-assessment' : 'Post-assessment'

  return (
    <Wizard
      title={assessment ? `Edit ${assessment.title}` : `New ${kind === 'PRE' ? 'pre' : 'post'}-assessment`}
      steps={[
        { id: 'details', title: 'Details', problems: title.trim() ? 0 : 1 },
        { id: 'settings', title: 'Settings' },
        { id: 'questions', title: 'Questions', problems: questions.length ? questionProblems : 1 },
        { id: 'review', title: 'Review & save' },
      ]}
      step={step}
      onStep={setStep}
      onClose={onClose}
      onSave={save}
      canSave={!!valid}
      saveLabel="Save assessment"
    >
      {step === 'details' && (
        <WizardCard icon={FileText} title="Details">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_140px]">
        <Field label="Title">
          <Input value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
        </Field>
        <Field label="Pass mark (%)">
          <Input type="number" min={0} max={100} value={passMark} onChange={(e) => setPassMark(e.target.value)} />
        </Field>
        <Field label="Topic" hint="Shown in failure reports">
          <Input value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="e.g. Call Center Certification" />
        </Field>
        <Field label="Grading">
          <Select value={grading} onChange={(e) => setGrading(e.target.value as 'score' | 'passfail')}>
            <option value="score">Score</option>
            <option value="passfail">Pass / fail</option>
          </Select>
        </Field>
      </div>

        </WizardCard>
      )}

      {step === 'settings' && (
        <WizardCard icon={Settings2} title="Settings">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <label className="flex items-center gap-2 rounded-xl border border-zinc-200 px-3 py-2 text-sm">
          <input type="checkbox" className="accent-mpesa-600" checked={mandatory} onChange={(e) => setMandatory(e.target.checked)} />
          Must pass to complete only
        </label>
        <label className="flex items-center gap-2 rounded-xl border border-zinc-200 px-3 py-2 text-sm">
          <input type="checkbox" className="accent-mpesa-600" checked={shuffle} onChange={(e) => setShuffle(e.target.checked)} />
          Shuffle question order
        </label>
        <label className="flex items-center gap-2 rounded-xl border border-zinc-200 px-3 py-2 text-sm">
          <input type="checkbox" className="accent-mpesa-600" checked={lockAfterDeadline} onChange={(e) => setLockAfterDeadline(e.target.checked)} />
          Lock after deadline
        </label>
        <Field label="Deadline">
          <Input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
        </Field>
        <Field label="Time limit (minutes)" hint="Empty = untimed">
          <Input type="number" min={1} value={timeLimitMinutes} onChange={(e) => setTimeLimitMinutes(e.target.value)} />
        </Field>
        <Field label="Timer scope">
          <Select value={timerScope} onChange={(e) => setTimerScope(e.target.value as 'test' | 'question')}>
            <option value="test">Whole test</option>
            <option value="question">Per question</option>
          </Select>
        </Field>
        <Field label="Max attempts" hint="Empty = unlimited">
          <Input type="number" min={1} value={maxAttempts} onChange={(e) => setMaxAttempts(e.target.value)} />
        </Field>
      </div>

        </WizardCard>
      )}

      {step === 'questions' && (
        <WizardCard
          icon={ListChecks}
          title={`Questions (${questions.length})`}
          action={
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" variant="outline" onClick={() => setBulkOpen(true)}>
                <FileSpreadsheet className="size-3.5" /> Bulk upload
              </Button>
              <Button size="sm" variant="outline" onClick={() => setImportOpen(true)}>
                <FileUp className="size-3.5" /> Import from doc
              </Button>
              <Button size="sm" onClick={() => setBankOpen(true)}>
                <Library className="size-3.5" /> Add from bank
              </Button>
              <Button size="sm" variant="primary" onClick={() => setEditingQuestion('new')}>
                <Plus className="size-3.5" /> Add question
              </Button>
            </div>
          }
        >
          {questions.length ? (
            <ol className="space-y-2.5">
              {questions.map((q, i) => (
                <li key={q.id} className="flex items-start gap-3 rounded-xl border border-zinc-200 p-3.5">
                  <span className="grid size-7 shrink-0 place-items-center rounded-full bg-zinc-100 text-xs font-bold text-zinc-700">{i + 1}</span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-zinc-900">{q.question}</p>
                    <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-zinc-600">
                      <Badge>{QUESTION_TYPES.find((t) => t.value === q.type)?.label}</Badge>
                      <Badge tone="amber">Weight {q.weight}</Badge>
                      {categoryLabel(q) && <Badge tone="blue">{categoryLabel(q)}</Badge>}
                      {q.type === 'mcq' && (
                        <span>
                          {(q.options ?? []).length} choices · correct: {typeof q.answer === 'number' ? (q.options?.[q.answer] ?? '—') : '—'}
                          {q.shuffleOptions ? ' · shuffled' : ''}
                        </span>
                      )}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-0.5">
                    <Button size="sm" variant="ghost" disabled={i === 0} onClick={() => moveQuestion(i, -1)} aria-label="Move up">
                      <ChevronLeft className="size-3.5 rotate-90" />
                    </Button>
                    <Button size="sm" variant="ghost" disabled={i === questions.length - 1} onClick={() => moveQuestion(i, 1)} aria-label="Move down">
                      <ChevronRight className="size-3.5 rotate-90" />
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setEditingQuestion(q)} aria-label="Edit question">
                      <Pencil className="size-3.5" />
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setQuestions(questions.filter((_, j) => j !== i))} aria-label="Remove question">
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <Empty
              icon={FileQuestion}
              title="No questions yet"
              text="Add them one by one, upload a spreadsheet, import a document or pick from the question bank."
              action={
                <Button variant="primary" onClick={() => setEditingQuestion('new')}>
                  <Plus className="size-4" /> Add question
                </Button>
              }
            />
          )}
        </WizardCard>
      )}

      {step === 'review' && (
        <WizardCard icon={CheckCircle2} title="Review & save">
          <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
            {[
              ['Title', title.trim() || 'Not provided'],
              ['Type', kindLabel],
              ['Topic', topic.trim() || '—'],
              ['Pass mark', `${Number(passMark) || 0}% · ${grading === 'score' ? 'Score' : 'Pass / fail'}`],
              ['Mandatory', mandatory ? 'Yes — must pass to complete' : 'No'],
              ['Time limit', timeLimitMinutes ? `${timeLimitMinutes} min · ${timerScope === 'test' ? 'whole test' : 'per question'}` : 'Untimed'],
              ['Attempts', maxAttempts || 'Unlimited'],
              ['Deadline', deadline ? `${deadline}${lockAfterDeadline ? ' · locks after' : ''}` : '—'],
              ['Shuffle', shuffle ? 'Question order shuffled' : 'Fixed order'],
              ['Questions', `${questions.length} · ${questions.reduce((n, q) => n + q.weight, 0)} points`],
            ].map(([k, v]) => (
              <div key={k} className="min-w-0">
                <dt className="text-xs text-zinc-500">{k}</dt>
                <dd className="mt-0.5 text-sm font-medium break-words text-zinc-900">{v}</dd>
              </div>
            ))}
          </dl>
          {!valid && (
            <p className="flex items-center gap-2 rounded-xl bg-brand-50 px-4 py-3 text-sm font-medium text-brand-800">
              <AlertTriangle className="size-4 shrink-0" />
              {!title.trim() ? 'Add a title in Details.' : 'Some questions are incomplete — each needs text, and multiple choice needs two options and a correct answer.'}
            </p>
          )}
        </WizardCard>
      )}
      {editingQuestion && <QuestionModal question={editingQuestion === 'new' ? undefined : editingQuestion} onSave={saveQuestion} onClose={() => setEditingQuestion(null)} />}
      {bulkOpen && (
        <BulkQuestionsModal
          onImport={(qs) => {
            setQuestions((cur) => [...cur, ...qs])
            toast(`Added ${qs.length} question${qs.length === 1 ? '' : 's'}`)
          }}
          onClose={() => setBulkOpen(false)}
        />
      )}
      {bankOpen && (
        <BankPicker
          onAdd={(q) => {
            setQuestions([...questions, q])
            setBankOpen(false)
          }}
          onClose={() => setBankOpen(false)}
        />
      )}
      {importOpen && (
        <ImportQuestionsModal
          open
          onClose={() => setImportOpen(false)}
          onImport={handleImport}
          existingCount={questions.length}
        />
      )}
    </Wizard>
  )
}

export function AdminAssessments() {
  const { kind: kindParam = 'pre' } = useParams()
  const kind: AssessmentKind = kindParam === 'post' ? 'POST' : 'PRE'
  const { data, update } = useAdmin()
  const scope = useScope()
  const allowDelete = canDelete(data, scope.role)
  const { toast } = useFeedback()
  const [tab, setTab] = useState<'list' | 'bank'>('list')
  // "?new=1" (from "+ Create new" in the schedule form) opens the new-assessment editor straight away.
  const [editing, setEditing] = useState<Assessment | 'new' | null>(() => (new URLSearchParams(window.location.search).get('new') ? 'new' : null))
  const [viewing, setViewing] = useState<Assessment | null>(null)
  const [bankOpen, setBankOpen] = useState(false)
  const [bankEditing, setBankEditing] = useState<QuestionBankItem | null>(null)
  const [bankImportOpen, setBankImportOpen] = useState(false)
  const [bankBulkOpen, setBankBulkOpen] = useState(false)
  // Assessment cards page ten at a time.
  const pageSize = 10
  const [page, setPage] = useState(0)
  const list = data.assessments.filter((a) => a.kind === kind)
  const pageCount = Math.max(1, Math.ceil(list.length / pageSize))
  const currentPage = Math.min(page, pageCount - 1)
  const visibleList = list.slice(currentPage * pageSize, (currentPage + 1) * pageSize)
  const label = kind === 'PRE' ? 'Pre-Assessments' : 'Post-Assessments'

  const handleBankImport = (importedQuestions: AssessmentQuestion[], mode: 'append' | 'replace') => {
    const items: QuestionBankItem[] = importedQuestions.map((q) => ({
      id: uid('qb'),
      category: 'General',
      type: q.type,
      question: q.question,
      options: q.options,
      answer: q.answer,
      weight: q.weight ?? 1,
    }))
    update(
      (d) => ({
        ...d,
        questionBank: mode === 'replace' ? items : [...d.questionBank, ...items],
      }),
      { action: `Imported ${items.length} questions to bank`, target: `${items.length} questions` },
    )
    toast(`Imported ${items.length} questions to bank`)
  }

  const toBankItem = (q: AssessmentQuestion, id?: string): QuestionBankItem => ({
    id: id ?? uid('qb'),
    category: q.category ?? 'General',
    subcategory: q.subcategory,
    type: q.type,
    question: q.question,
    options: q.options,
    answer: q.answer,
    weight: q.weight ?? 1,
    shuffleOptions: q.shuffleOptions,
  })
  const saveBankQuestion = (q: AssessmentQuestion) => {
    const editingId = bankEditing?.id
    update(
      (d) => ({ ...d, questionBank: editingId ? d.questionBank.map((x) => (x.id === editingId ? toBankItem(q, editingId) : x)) : [...d.questionBank, toBankItem(q)] }),
      { action: editingId ? 'Updated bank question' : 'Added question to bank', target: q.question },
    )
    toast(editingId ? 'Bank question updated' : 'Question added to bank')
  }
  const handleBankBulk = (qs: AssessmentQuestion[]) => {
    update((d) => ({ ...d, questionBank: [...d.questionBank, ...qs.map((q) => toBankItem(q))] }), { action: `Uploaded ${qs.length} questions to bank`, target: `${qs.length} questions` })
    toast(`Added ${qs.length} question${qs.length === 1 ? '' : 's'} to the bank`)
  }

  const clone = (a: Assessment) => {
    const copy: Assessment = { ...a, id: uid('a'), title: `${a.title} (copy)`, templateOf: a.id }
    update((d) => ({ ...d, assessments: [...d.assessments, copy] }), { action: 'Cloned assessment', target: a.title })
    toast('Cloned — results trace back to the original')
  }

  const remove = (a: Assessment) => {
    update(
      (d) => ({
        ...d,
        assessments: d.assessments.filter((x) => x.id !== a.id),
        trainings: d.trainings.map((t) => ({ ...t, preAssessmentId: t.preAssessmentId === a.id ? undefined : t.preAssessmentId, postAssessmentId: t.postAssessmentId === a.id ? undefined : t.postAssessmentId })),
        journeys: d.journeys.map((j) => ({ ...j, modules: j.modules.map((m) => ({ ...m, assessmentId: m.assessmentId === a.id ? undefined : m.assessmentId })) })),
        submissions: d.submissions.filter((s) => s.assessmentId !== a.id),
      }),
      { action: 'Deleted assessment', target: a.title },
    )
  }

  return (
    <>
      <PageHeader
        title={label}
        description={kind === 'PRE' ? 'Measure what participants know before a training.' : 'Certify what participants learned after a training.'}
      />
      <TabBar>
        <Tabs value={tab} onChange={setTab} items={[{ value: 'list', label: 'Assessments', count: list.length }, { value: 'bank', label: 'Question bank', count: data.questionBank.length }]} />
        {tab === 'bank' ? (
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={() => setBankBulkOpen(true)}>
              <FileSpreadsheet className="size-4" /> Bulk upload
            </Button>
            <Button variant="outline" onClick={() => setBankImportOpen(true)}>
              <FileUp className="size-4" /> Import from doc
            </Button>
            <Button variant="primary" onClick={() => setBankOpen(true)}>
              <Plus className="size-4" /> New bank question
            </Button>
          </div>
        ) : (
          <Button variant="primary" onClick={() => setEditing('new')}><Plus className="size-4" /> New assessment</Button>
        )}
      </TabBar>

      {tab === 'bank' ? (
        <Table head={['Category', 'Type', 'Weight', 'Question', 'Correct answer / model', '']} minWidth={900}>
          {data.questionBank.map((q) => (
            <tr key={q.id} className="hover:bg-zinc-50">
              <td className="px-4 py-3"><Badge tone="blue">{categoryLabel(q) || 'General'}</Badge></td>
              <td className="px-4 py-3 text-zinc-600">{QUESTION_TYPES.find((t) => t.value === q.type)?.label}</td>
              <td className="px-4 py-3 text-zinc-600 tabular-nums">{q.weight}</td>
              <td className="px-4 py-3 max-w-md"><span className="line-clamp-2 text-sm text-zinc-900">{q.question}</span></td>
              <td className="px-4 py-3 max-w-md">
                <span className="line-clamp-2 text-sm text-zinc-600">
                  {q.type === 'mcq' ? (q.options?.[typeof q.answer === 'number' ? q.answer : 0] ?? '—') : (typeof q.answer === 'string' ? q.answer : '—')}
                </span>
              </td>
              <td className="px-4 py-3">
                <div className="flex justify-end">
                  <Button size="sm" variant="ghost" onClick={() => setBankEditing(q)} aria-label="Edit">
                    <Pencil className="size-3.5" />
                  </Button>
                  {allowDelete && (
                    <Button size="sm" variant="ghost" onClick={() => update((d) => ({ ...d, questionBank: d.questionBank.filter((x) => x.id !== q.id) }), { action: 'Deleted bank question', target: q.question })} aria-label="Delete">
                      <Trash2 className="size-3.5" />
                    </Button>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </Table>
      ) : list.length ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {visibleList.map((a) => {
            const used = data.trainings.filter((t) => t.preAssessmentId === a.id || t.postAssessmentId === a.id)
            return (
              <Card key={a.id} className="flex flex-col">
                <div className="flex items-start justify-between gap-3">
                  <span className="grid size-10 place-items-center rounded-xl bg-zinc-100 text-zinc-700">
                    <ClipboardList className="size-5" />
                  </span>
                  <Badge tone={kind === 'PRE' ? 'blue' : 'green'}>{kind}</Badge>
                </div>
                <h3 className="mt-3 font-bold text-zinc-900">{a.title}</h3>
                <p className="mt-1 flex-1 text-sm text-zinc-500">
                  {a.questions.length} questions · {a.passMark ? `pass mark ${a.passMark}%` : 'not graded'} · used in {used.length} training{used.length === 1 ? '' : 's'}
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
                  {a.mandatory && <Badge tone="amber">Mandatory</Badge>}
                  {a.timeLimitMinutes && <Badge>{a.timeLimitMinutes} min</Badge>}
                  {a.maxAttempts && <Badge>{a.maxAttempts} attempts</Badge>}
                  {a.shuffle && <Badge>Shuffled</Badge>}
                  {a.deadline && <Badge tone="red">Deadline {a.deadline}</Badge>}
                  {a.templateOf && <Badge tone="zinc">Clone</Badge>}
                </div>
                <div className="mt-4 flex gap-2">
                  <Button size="sm" onClick={() => setViewing(a)}>
                    Preview
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setEditing(a)}>
                    Edit
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => clone(a)}>
                    <Copy className="size-3.5" /> Clone
                  </Button>
                  {allowDelete && (
                    <Button size="sm" variant="ghost" onClick={() => remove(a)} aria-label="Delete">
                      <Trash2 className="size-3.5" />
                    </Button>
                  )}
                </div>
              </Card>
            )
          })}
        </div>
      ) : (
        <Card>
          <Empty icon={ClipboardList} title={`No ${label.toLowerCase()} yet`} action={<Button onClick={() => setEditing('new')}>Create one</Button>} />
        </Card>
      )}
      <Pager page={currentPage} pageSize={pageSize} total={list.length} onPage={setPage} label="assessments" />

      {editing && <AssessmentModal kind={kind} assessment={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
      {(bankOpen || bankEditing) && (
        <QuestionModal
          requireCategory
          title={bankEditing ? 'Edit bank question' : 'New bank question'}
          question={bankEditing ? ({ ...bankEditing } as AssessmentQuestion) : undefined}
          onSave={saveBankQuestion}
          onClose={() => (setBankOpen(false), setBankEditing(null))}
        />
      )}
      {bankBulkOpen && <BulkQuestionsModal requireCategory onImport={handleBankBulk} onClose={() => setBankBulkOpen(false)} />}
      {bankImportOpen && (
        <ImportQuestionsModal
          open
          onClose={() => setBankImportOpen(false)}
          onImport={handleBankImport}
          existingCount={data.questionBank.length}
        />
      )}
      {viewing && (
        <Modal open onClose={() => setViewing(null)} title={viewing.title} description={`${viewing.questions.length} questions`} wide>
          <ol className="space-y-4">
            {viewing.questions.map((q, i) => (
              <li key={q.id}>
                <p className="text-sm font-medium text-zinc-900">
                  {i + 1}. {q.question}
                </p>
                <p className="mt-1 flex flex-wrap gap-1.5 text-xs">
                  <Badge>{QUESTION_TYPES.find((t) => t.value === q.type)?.label}</Badge>
                  <Badge tone="amber">Weight {q.weight}</Badge>
                  {categoryLabel(q) && <Badge tone="blue">{categoryLabel(q)}</Badge>}
                </p>
                {q.type === 'mcq' ? (
                  <ul className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {(q.options ?? []).map((o, oi) => (
                      <li key={oi} className={cn('flex items-center gap-2 rounded-xl border px-3 py-2 text-sm', oi === q.answer ? 'border-mpesa-500 bg-mpesa-500/10 text-zinc-900' : 'border-zinc-200 text-zinc-600')}>
                        {oi === q.answer && <CheckCircle2 className="size-4 text-mpesa-600" />}
                        {o}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 rounded-xl border border-zinc-200 bg-zinc-50 p-3 text-sm text-zinc-600">
                    {typeof q.answer === 'string' && q.answer ? q.answer : 'Graded manually — no model answer set.'}
                  </p>
                )}
              </li>
            ))}
          </ol>
        </Modal>
      )}
    </>
  )
}

/* -------------------------------- Submissions --------------------------------- */

function GradeModal({ submission, onClose }: { submission: AssessmentSubmission; onClose: () => void }) {
  const { data, update } = useAdmin()
  const { toast } = useFeedback()
  const [score, setScore] = useState(String(submission.score ?? ''))
  const [comment, setComment] = useState(submission.comment ?? '')

  const assessment = data.assessments.find((a) => a.id === submission.assessmentId)
  const aiSuggestion = useMemo(() => {
    if (!assessment) return null
    return autoGradeSubmission(assessment, submission)
  }, [assessment, submission])

  const applyAiGrading = () => {
    if (!aiSuggestion) return
    setScore(String(aiSuggestion.overallScore))
    setComment(aiSuggestion.summaryComment)
    toast('Applied AI score & feedback!')
  }

  const save = () => {
    update(
      (d) => ({
        ...d,
        submissions: d.submissions.map((s) => (s.id === submission.id ? { ...s, score: Number(score) || 0, status: 'graded' as const, comment: comment.trim() || undefined } : s)),
      }),
      { action: 'Graded submission', target: submission.id, silent: true, changes: [{ field: 'Score', from: submission.score !== undefined ? String(submission.score) : '—', to: String(Number(score) || 0) }] },
    )
    toast('Submission graded')
    onClose()
  }

  return (
    <Modal open onClose={onClose} title="Grade submission" footer={<>
      <Button onClick={onClose}>Cancel</Button>
      <Button variant="primary" disabled={score === ''} onClick={save}>Save grade</Button>
    </>}>
      <div className="space-y-4">
        {aiSuggestion && (
          <div className="rounded-xl border border-purple-200 bg-gradient-to-br from-purple-50/70 via-indigo-50/30 to-white p-3.5 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-bold text-purple-900">
                <Sparkles className="size-4 text-purple-600" /> AI Grading Assistant
              </span>
              <button
                type="button"
                onClick={applyAiGrading}
                className="inline-flex items-center gap-1.5 rounded-lg bg-purple-600 px-2.5 py-1 text-xs font-semibold text-white shadow-xs hover:bg-purple-700 transition"
              >
                <Wand2 className="size-3.5" /> Apply AI Evaluation
              </button>
            </div>
            <p className="mt-2 text-xs text-purple-950">
              AI Suggested Score: <strong className="text-sm font-black text-purple-700">{aiSuggestion.overallScore}%</strong>
              {aiSuggestion.descriptiveCount > 0 && (
                <span className="ml-1 text-zinc-500 font-normal">
                  ({aiSuggestion.descriptiveCount} descriptive questions evaluated)
                </span>
              )}
            </p>
            <p className="mt-1 text-[11px] text-zinc-600 italic bg-white/70 p-2 rounded-lg border border-purple-100">
              "{aiSuggestion.summaryComment}"
            </p>
          </div>
        )}

        <Field label="Score (%)">
          <Input type="number" min={0} max={100} value={score} onChange={(e) => setScore(e.target.value)} autoFocus />
        </Field>
        <Field label="Trainer comment">
          <Textarea value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Feedback for the learner…" />
        </Field>
      </div>
    </Modal>
  )
}

function SubmissionView({ submission, onClose }: { submission: AssessmentSubmission; onClose: () => void }) {
  const { data } = useAdmin()
  const assessment = data.assessments.find((a) => a.id === submission.assessmentId)
  const person = data.people.find((p) => p.id === submission.personId)
  const training = data.trainings.find((t) => t.id === submission.trainingId)
  return (
    <Modal open onClose={onClose} title={assessment?.title ?? 'Submission'} description={`${person?.name ?? '?'} · ${training?.name ?? ''} · attempt ${submission.attempt}`} wide>
      <ol className="space-y-4">
        {assessment?.questions.map((q) => {
          const answer = submission.answers[q.id]
          const isDescriptive = q.type === 'descriptive'
          const evalResult = isDescriptive && typeof answer === 'string' && typeof q.answer === 'string'
            ? scoreDescriptiveAnswer(answer, q.answer)
            : null

          return (
            <li key={q.id}>
              <p className="text-sm font-medium text-zinc-900">{q.question}</p>
              {q.type === 'mcq' ? (
                <div className="mt-1.5 text-sm">
                  <span className="text-zinc-600">Answer: {q.options?.[typeof answer === 'number' ? answer : -1] ?? '—'}</span>
                  {typeof q.answer === 'number' && (
                    <span className={cn('ml-2 font-medium', answer === q.answer ? 'text-mpesa-600' : 'text-brand-600')}>
                      {answer === q.answer ? '· correct' : `· correct: ${q.options?.[q.answer] ?? '—'}`}
                    </span>
                  )}
                </div>
              ) : (
                <div className="mt-1.5 space-y-2 rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 text-sm text-zinc-700">
                  <div>
                    <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400 block mb-1">Learner Response</span>
                    {typeof answer === 'string' && answer ? answer : <span className="italic text-zinc-400">No answer</span>}
                  </div>
                  {typeof q.answer === 'string' && q.answer && (
                    <div className="border-t border-zinc-200/80 pt-2">
                      <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400 block mb-0.5">Model Answer</span>
                      <p className="text-xs text-zinc-600">{q.answer}</p>
                    </div>
                  )}

                  {evalResult && (
                    <div className="border-t border-purple-200/80 pt-2.5 mt-2 bg-purple-50/50 p-2.5 rounded-lg">
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <span className="flex items-center gap-1 font-bold text-purple-900">
                          <Sparkles className="size-3.5 text-purple-600" /> AI Concept Evaluation
                        </span>
                        <span className="font-bold text-purple-800">Match: {evalResult.score}%</span>
                      </div>
                      <div className="flex flex-wrap gap-1 mb-1.5">
                        {evalResult.matchedKeywords.map((kw) => (
                          <span key={kw} className="inline-flex items-center gap-0.5 rounded-md bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                            ✓ {kw}
                          </span>
                        ))}
                        {evalResult.missingKeywords.map((kw) => (
                          <span key={kw} className="inline-flex items-center gap-0.5 rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                            − {kw}
                          </span>
                        ))}
                      </div>
                      <p className="text-xs text-purple-950 font-medium">{evalResult.feedback}</p>
                    </div>
                  )}
                </div>
              )}
            </li>
          )
        })}
      </ol>
    </Modal>
  )
}

export function AdminSubmissions() {
  const { data, update } = useAdmin()
  const { toast } = useFeedback()
  const [assessmentId, setAssessmentId] = useState('')
  const [page, setPage] = useState(0)
  const [grading, setGrading] = useState<AssessmentSubmission | null>(null)
  const [viewing, setViewing] = useState<AssessmentSubmission | null>(null)

  const rows = data.submissions.filter((s) => !assessmentId || s.assessmentId === assessmentId)
  const pageSize = 10
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize))
  const currentPage = Math.min(page, pageCount - 1)
  const visibleRows = rows.slice(currentPage * pageSize, (currentPage + 1) * pageSize)
  const graded = rows.filter((s) => s.status === 'graded' && s.score !== undefined)
  const average = graded.length ? graded.reduce((a, s) => a + (s.score ?? 0), 0) / graded.length : 0
  const needsGrading = rows.filter((s) => s.status === 'needs-grading').length
  const failed = graded.filter((s) => {
    const a = data.assessments.find((x) => x.id === s.assessmentId)
    return a && a.passMark > 0 && (s.score ?? 0) < a.passMark
  }).length
  const exportSubmissions = () => {
    const answerRows = rows.flatMap((submission) => {
      const assessment = data.assessments.find((item) => item.id === submission.assessmentId)
      const person = data.people.find((item) => item.id === submission.personId)
      const training = data.trainings.find((item) => item.id === submission.trainingId)
      const questions = assessment?.questions ?? []
      if (!questions.length) return [[
        submission.id, person?.name ?? '', person?.email ?? '', person?.department ?? '', assessment?.title ?? '', training?.name ?? '', submission.attempt, submission.score ?? '', submission.status, submission.submittedAt, '', '', '',
      ]]
      return questions.map((question, index) => {
        const value = submission.answers[question.id]
        const answer = question.type === 'mcq' && typeof value === 'number' ? question.options?.[value] ?? String(value) : value === undefined ? '' : String(value)
        return [submission.id, person?.name ?? '', person?.email ?? '', person?.department ?? '', assessment?.title ?? '', training?.name ?? '', submission.attempt, submission.score ?? '', submission.status, submission.submittedAt, index + 1, question.question, answer]
      })
    })
    exportXlsx('assessment-submissions.xlsx', [
      {
        name: 'Submissions',
        header: ['Submission ID', 'Participant', 'Email', 'Department', 'Assessment', 'Training', 'Attempt', 'Score', 'Status', 'Comment', 'Started', 'Submitted'],
        rows: rows.map((submission) => [
          submission.id,
          data.people.find((person) => person.id === submission.personId)?.name ?? '',
          data.people.find((person) => person.id === submission.personId)?.email ?? '',
          data.people.find((person) => person.id === submission.personId)?.department ?? '',
          data.assessments.find((assessment) => assessment.id === submission.assessmentId)?.title ?? '',
          data.trainings.find((training) => training.id === submission.trainingId)?.name ?? '',
          submission.attempt,
          submission.score ?? '',
          submission.status,
          submission.comment ?? '',
          submission.startedAt,
          submission.submittedAt,
        ]),
      },
      {
        name: 'Answers',
        header: ['Submission ID', 'Participant', 'Email', 'Department', 'Assessment', 'Training', 'Attempt', 'Score', 'Status', 'Submitted', 'Question #', 'Question', 'Answer'],
        rows: answerRows,
      },
    ])
  }

  return (
    <>
      <PageHeader
        title="Assessment Submissions"
        description="Results and grading for learner attempts."
        actions={
          <>
          {needsGrading > 0 && (
            <Button
              variant="primary"
              className="bg-purple-600! hover:bg-purple-700! ring-purple-600/30 text-white"
              onClick={() => {
                let count = 0
                update((d) => {
                  const updated = d.submissions.map((sub) => {
                    if (sub.status !== 'needs-grading') return sub
                    const assess = d.assessments.find((a) => a.id === sub.assessmentId)
                    if (!assess) return sub
                    count++
                    const res = autoGradeSubmission(assess, sub)
                    return {
                      ...sub,
                      status: 'graded' as const,
                      score: res.overallScore,
                      comment: res.summaryComment,
                    }
                  })
                  return { ...d, submissions: updated }
                }, {
                  action: `AI auto-graded ${needsGrading} submissions`,
                  target: 'Assessment Submissions',
                })
                toast(`AI auto-graded ${count} submissions successfully!`)
              }}
            >
              <Sparkles className="size-4" /> AI Auto-Grade All ({needsGrading})
            </Button>
          )}
          <Select value={assessmentId} onChange={(e) => { setAssessmentId(e.target.value); setPage(0) }} aria-label="Assessment" className="w-auto">
            <option value="">All assessments</option>
            {data.assessments.map((a) => (
              <option key={a.id} value={a.id}>
                {a.title}
              </option>
            ))}
          </Select>
          <Button onClick={exportSubmissions} disabled={!rows.length}>
            Export submissions
          </Button>
          </>
        }
      />
      <div className="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-4">
          <StatCard tone="zinc" label="Submitted" value={rows.length} />
          <StatCard tone="green" label="Average score" value={graded.length ? `${average.toFixed(0)}%` : '—'} />
          <StatCard tone="amber" label="Needs grading" value={needsGrading} />
          <StatCard tone="red" label="Failed" value={failed} />
      </div>

      <Table head={['Participant', 'Assessment', 'Training', 'Attempt', 'Score', 'Status', 'Submitted', '']} minWidth={980}>
        {visibleRows.map((s) => {
          const a = data.assessments.find((x) => x.id === s.assessmentId)
          const p = data.people.find((x) => x.id === s.personId)
          const t = data.trainings.find((x) => x.id === s.trainingId)
          const passed = s.status === 'graded' && s.score !== undefined && (a?.passMark ?? 0) > 0 ? (s.score ?? 0) >= a!.passMark : undefined
          return (
            <tr key={s.id} className="hover:bg-zinc-50">
              <td className="px-4 py-3">
                <div className="flex items-center gap-2">
                  <Avatar name={p?.name ?? '?'} size="sm" />
                  <span className="text-sm font-medium text-zinc-900">{p?.name ?? '?'}</span>
                </div>
              </td>
              <td className="px-4 py-3 max-w-52">
                <span className="line-clamp-1 text-sm text-zinc-700">{a?.title ?? s.assessmentId}</span>
                {a?.topic && <span className="block text-[10px] text-zinc-500 uppercase">{a.topic}</span>}
              </td>
              <td className="px-4 py-3 max-w-44"><span className="line-clamp-1 text-sm text-zinc-600">{t?.name ?? '—'}</span></td>
              <td className="px-4 py-3 text-zinc-600">#{s.attempt}</td>
              <td className="px-4 py-3">
                {s.score !== undefined ? (
                  <span className={cn('font-semibold', passed ? 'text-mpesa-600' : 'text-brand-600')}>{s.score}%</span>
                ) : (
                  <span className="text-zinc-400">—</span>
                )}
              </td>
              <td className="px-4 py-3">
                <Badge tone={s.status === 'graded' ? 'green' : 'amber'}>{s.status === 'graded' ? 'Graded' : 'Needs grading'}</Badge>
              </td>
              <td className="px-4 py-3 whitespace-nowrap text-zinc-600">{s.submittedAt}</td>
              <td className="px-4 py-3">
                <div className="flex justify-end gap-1">
                  <Button size="sm" variant="ghost" onClick={() => setViewing(s)}>
                    View
                  </Button>
                  {s.status === 'needs-grading' && (
                    <Button size="sm" variant="ghost" className="text-purple-700 hover:text-purple-800 hover:bg-purple-50" onClick={() => setGrading(s)}>
                      <Sparkles className="size-3.5" /> Grade
                    </Button>
                  )}
                </div>
              </td>
            </tr>
          )
        })}
      </Table>
      {rows.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs text-zinc-500">
          <span>Showing {currentPage * pageSize + 1}–{Math.min((currentPage + 1) * pageSize, rows.length)} of {rows.length} submissions</span>
          <div className="flex items-center gap-2">
            <Button size="sm" aria-label="Previous page" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}><ChevronLeft className="size-3.5" /></Button>
            <span className="whitespace-nowrap">Page {currentPage + 1} of {pageCount}</span>
            <Button size="sm" aria-label="Next page" disabled={currentPage >= pageCount - 1} onClick={() => setPage(currentPage + 1)}><ChevronRight className="size-3.5" /></Button>
          </div>
        </div>
      )}
      {rows.length === 0 && (
        <Card>
          <Empty icon={ClipboardList} title="No submissions yet" text="Submissions appear once learners complete an assessment." />
        </Card>
      )}
      {grading && <GradeModal submission={grading} onClose={() => setGrading(null)} />}
      {viewing && <SubmissionView submission={viewing} onClose={() => setViewing(null)} />}
    </>
  )
}
