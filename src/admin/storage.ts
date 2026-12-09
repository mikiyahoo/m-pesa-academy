import { seedAdminData } from './seed'
import type { AdminData } from './types'
import { currentUser, departmentAdminUser, LEARNER_GROUP_IDS } from '../data/trainings'
import { DEMO_LEARNER_ID } from '../lib/learner'

/**
 * The prototype keeps all admin data in this browser's localStorage. It's read outside the
 * admin store too (e.g. the invite sign-in page runs before anyone is logged in).
 * Bump the version when the data shape changes so old browser data is replaced by the new seed.
 */
export const ADMIN_STORAGE_KEY = 'mpesa-learning:admin:v8'
const ASSIGNMENT_SAMPLE_MIGRATION_KEY = 'mpesa-learning:assignment-samples:v2'

/** The learner portal's demo account as an admin person (group ISON), so admins can invite and assign them. */
/** Demo department admin (Enterprise) so the role can be tried without setting it up first. */
export const DEMO_DEPARTMENT_ADMIN_ID = 'dept-admin-demo'
/** Demo: when no training is public or run by a department yet, a few get one so the Visibility page has all three kinds. */
function withSampleVisibility(data: AdminData): AdminData {
  if (data.trainings.some((t) => t.isPublic || t.department)) return data
  const pool = data.trainings.filter((t) => t.status === 'SCHEDULED' && t.id !== 'qr-demo-today')
  const picks: Partial<AdminData['trainings'][number]>[] = [{ isPublic: true }, { isPublic: true }, { department: 'Enterprise' }, { department: 'Enterprise' }, { department: 'Retail' }]
  const byId = new Map(pool.slice(0, picks.length).map((t, i) => [t.id, picks[i]]))
  if (!byId.size) return data
  return { ...data, trainings: data.trainings.map((t) => (byId.has(t.id) ? { ...t, ...byId.get(t.id) } : t)) }
}

/** Demo: when no training has additional materials yet, a few of the demo learner's trainings get some. */
function withSampleExtraMaterials(data: AdminData): AdminData {
  if (data.trainings.some((t) => t.extraMaterialIds?.length)) return data
  const picks = [['mat6', 'mat8'], ['mat5'], ['mat4', 'mat1']]
  const targets = data.trainings.filter((t) => t.participantIds?.includes(DEMO_LEARNER_ID) && t.id !== 'qr-demo-today').slice(0, picks.length)
  if (!targets.length) return data
  const ids = new Map(targets.map((t, i) => [t.id, picks[i].filter((m) => data.materials.some((x) => x.id === m))]))
  return { ...data, trainings: data.trainings.map((t) => (ids.get(t.id)?.length ? { ...t, extraMaterialIds: ids.get(t.id) } : t)) }
}

const QR_DEMO_ID = 'qr-demo-today'

/**
 * Demo: append a run of sample sessions so the trainings list has enough rows to page through
 * (and every status/filter has something to show). One-time per browser, and never over a full list.
 */
const SAMPLE_TRAININGS_KEY = 'mpesa-learning:sample-trainings:v1'

export function addSampleTrainings(data: AdminData): AdminData {
  const journeys = data.journeys
  const types = data.trainingTypes
  const categories = data.categories
  const participants = data.people.filter((p) => p.role === 'Participant' && p.status === 'Active').map((p) => p.id)
  const trainers = data.people.filter((p) => p.role === 'Trainer' && p.status === 'Active').map((p) => p.id)
  if (!journeys.length || !types.length || !participants.length || !trainers.length) return data
  const feedbackFormId = data.feedbackForms[0]?.id
  const preAssessments = data.assessments.filter((a) => a.kind === 'PRE').map((a) => a.id)
  const postAssessments = data.assessments.filter((a) => a.kind === 'POST').map((a) => a.id)
  const today = new Date()
  const day = (offset: number) => {
    const date = new Date(today)
    date.setDate(date.getDate() + offset)
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
  }
  type SampleStatus = AdminData['trainings'][number]['status']
  const samples: { j: number; suffix: string; status: SampleStatus; offset: number; time: [string, string]; location: string; online?: boolean; description: string }[] = [
    { j: 0, suffix: 'Batch 60', status: 'SCHEDULED', offset: 4, time: ['09:00', '17:00'], location: 'ISON Office', description: 'Certification batch for new ISON call center agents.' },
    { j: 0, suffix: 'Batch 58 Refresher', status: 'COMPLETED', offset: -40, time: ['09:00', '12:00'], location: 'Safaricom HQ — Room 4B', description: 'Refresher for Batch 58 agents on the new tariffs.' },
    { j: 1, suffix: 'Cohort 13', status: 'SCHEDULED', offset: 7, time: ['13:00', '17:00'], location: 'ONLINE', online: true, description: 'Weekly soft-skills cohort for frontline staff.' },
    { j: 2, suffix: 'Hawassa', status: 'COMPLETED', offset: -60, time: ['10:00', '16:00'], location: 'Hawassa Regional Office', description: 'Onboarding for new agents in the Sidama region.' },
    { j: 2, suffix: 'Adama', status: 'COMPLETED', offset: -33, time: ['10:00', '16:00'], location: 'Adama Branch', description: 'Onboarding for new agents in Adama.' },
    { j: 2, suffix: 'Bishoftu', status: 'SCHEDULED', offset: 12, time: ['10:00', '16:00'], location: 'Bishoftu Branch', description: 'Agent onboarding for the Bishoftu cluster.' },
    { j: 2, suffix: 'Jimma', status: 'COMPLETED', offset: -75, time: ['10:00', '16:00'], location: 'Jimma Regional Office', description: 'Agent onboarding for the Jimma region.' },
    { j: 2, suffix: 'Bahir Dar', status: 'SCHEDULED', offset: 19, time: ['10:00', '16:00'], location: 'Bahir Dar Regional Office', description: 'Agent onboarding for the Bahir Dar region.' },
    { j: 2, suffix: 'Mekelle', status: 'COMPLETED', offset: -52, time: ['10:00', '16:00'], location: 'Mekelle Regional Office', description: 'Agent onboarding for the Mekelle region.' },
    { j: 1, suffix: 'Dire Dawa', status: 'ONGOING', offset: -1, time: ['13:00', '17:00'], location: 'Dire Dawa Branch', description: 'Customer care upskilling session.' },
    { j: 2, suffix: 'Gondar', status: 'SCHEDULED', offset: 26, time: ['10:00', '16:00'], location: 'Gondar Branch', description: 'Agent onboarding for the Gondar region.' },
    { j: 1, suffix: 'Retail Refresher', status: 'COMPLETED', offset: -22, time: ['09:00', '12:00'], location: 'Bole Retail Shop — Training Room', description: 'Short refresher for retail team leads.' },
    { j: 1, suffix: 'Fraud Refresher', status: 'SCHEDULED', offset: 33, time: ['10:00', '12:00'], location: 'Safaricom HQ — Room 4B', description: 'Fraud escalation refresher for team leads.' },
    { j: 0, suffix: 'Partner Onboarding', status: 'COMPLETED', offset: -110, time: ['09:00', '17:00'], location: 'ISON Office', description: 'Partner onboarding batch from last quarter.' },
    { j: 0, suffix: 'Agent Refresher', status: 'CANCELLED', offset: -15, time: ['09:00', '12:00'], location: 'Addis Ababa HQ — Hall B', description: 'Cancelled because of low sign-ups.' },
    { j: 1, suffix: 'Internal Upskilling', status: 'COMPLETED', offset: -8, time: ['13:00', '17:00'], location: 'ONLINE', online: true, description: 'Internal upskilling for support staff.' },
    { j: 2, suffix: 'Enterprise Enablement', status: 'SCHEDULED', offset: 40, time: ['09:00', '17:00'], location: 'Safaricom HQ — Room 4B', description: 'Enterprise client enablement session.' },
    { j: 0, suffix: 'Batch 62', status: 'SCHEDULED', offset: 54, time: ['09:00', '17:00'], location: 'ISON Office', description: 'Next certification batch for new agents.' },
  ]
  const typeFor = (journeyName: string, index: number) => {
    const key = journeyName.toLowerCase()
    return types.find((type) => {
      const name = type.name.toLowerCase()
      return (key.includes('call center') && name.includes('call center')) || (key.includes('customer care') && name.includes('customer care')) || (key.includes('agent') && name.includes('agent'))
    }) ?? types[index % types.length]
  }
  const existing = new Set(data.trainings.map((t) => t.id))
  const added = samples
    .map((sample, index) => {
      const id = `sample-t${index + 1}`
      if (existing.has(id)) return null
      const journey = journeys[sample.j % journeys.length]
      const type = typeFor(journey.name, index)
      const category = categories[index % categories.length]
      const modules = journey.modules.map((module) => module.id)
      const count = 8 + (index % 4) * 2
      const start = participants.length > count ? (index * 7) % (participants.length - count + 1) : 0
      const participantIds = participants.slice(start, start + count)
      const percent = sample.status === 'COMPLETED' ? 100 : sample.status === 'ONGOING' ? 55 : 0
      const date = day(sample.offset)
      const trainerId = trainers[index % trainers.length]
      return {
        id,
        name: `${journey.name}-${sample.suffix}`,
        journeyId: journey.id,
        typeId: type.id,
        trainerId,
        trainerIds: [trainerId],
        date,
        startTime: sample.time[0],
        endTime: sample.time[1],
        location: sample.location,
        delivery: (sample.online ? 'Online' : 'Physical') as 'Online' | 'Physical',
        recurring: false,
        status: sample.status,
        participantIds,
        categoryId: category?.id,
        level: type.level,
        description: sample.description,
        ...(feedbackFormId && sample.status !== 'CANCELLED' ? { feedbackFormId } : {}),
        ...(sample.status === 'COMPLETED' && postAssessments.length ? { postAssessmentId: postAssessments[index % postAssessments.length] } : {}),
        ...(sample.status === 'COMPLETED' && preAssessments.length ? { preAssessmentId: preAssessments[index % preAssessments.length] } : {}),
        progress: Object.fromEntries(participantIds.map((pid) => [pid, Object.fromEntries(modules.map((module) => [module, percent]))])),
        ...(sample.online ? { teamsMeeting: { joinUrl: `https://teams.microsoft.com/l/meetup-join/sample-${index + 1}`, meetingId: '' } } : {}),
        history: [{ at: `${date}T09:00:00`, by: 'Fasil Wolde', action: 'Created' as const }],
      }
    })
    .filter((training): training is NonNullable<typeof training> => !!training)
  return added.length ? { ...data, trainings: [...data.trainings, ...added] } : data
}

function withSampleTrainings(data: AdminData): AdminData {
  try {
    if (localStorage.getItem(SAMPLE_TRAININGS_KEY) === 'done') return data
    if (data.trainings.length >= 25) {
      localStorage.setItem(SAMPLE_TRAININGS_KEY, 'done')
      return data
    }
    const next = addSampleTrainings(data)
    if (next === data) return data
    // Save straight away: the sign-in flow also reads the data, and the samples must be there when the
    // admin store loads rather than only in that first read.
    localStorage.setItem(ADMIN_STORAGE_KEY, JSON.stringify(next))
    localStorage.setItem(SAMPLE_TRAININGS_KEY, 'done')
    return next
  } catch {
    return data
  }
}

/**
 * Demo: an in-person session later today that hasn't started, with the demo trainee and trainer on it,
 * so opening the check-in QR (admin or trainer) can be tried end to end. It moves to today again
 * on a later day as long as no one has checked in yet.
 */
function withQrDemoTraining(data: AdminData): AdminData {
  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
  // Starts at the next full hour (at the latest 21:00), runs two hours.
  const startHour = Math.min(now.getHours() + 1, 21)
  const startTime = `${pad(startHour)}:00`
  const endTime = `${pad(startHour + 2)}:00`
  const existing = data.trainings.find((t) => t.id === QR_DEMO_ID)
  if (existing) {
    if (existing.date >= today || existing.checkins?.length || existing.checkinSession) return data
    return { ...data, trainings: data.trainings.map((t) => (t.id === QR_DEMO_ID ? { ...t, date: today, startTime, endTime, status: 'SCHEDULED' } : t)) }
  }
  const journey = data.journeys[0]
  const others = data.people.filter((p) => p.role === 'Participant' && p.id !== DEMO_LEARNER_ID && p.status === 'Active').slice(0, 4).map((p) => p.id)
  return {
    ...data,
    trainings: [
      {
        id: QR_DEMO_ID,
        name: 'Demo: In-person check-in practice',
        typeId: data.trainingTypes[0]?.id ?? '',
        journeyId: journey?.id,
        trainerId: 's3',
        trainerIds: ['s3'],
        date: today,
        startTime,
        endTime,
        location: 'Addis Ababa HQ — Hall B',
        delivery: 'Physical',
        categoryId: data.categories[0]?.id,
        level: 'Beginner',
        description: 'Open the check-in QR as the trainer or admin, then check in from the trainee course page.',
        status: 'SCHEDULED',
        participantIds: [DEMO_LEARNER_ID, ...others],
        feedbackFormId: data.feedbackForms[0]?.id,
        inviteLink: `${typeof window !== 'undefined' ? window.location.origin : ''}/invite/${QR_DEMO_ID}-demo`,
        history: [{ at: `${today}T08:00:00`, by: 'Training team', action: 'Created' }],
        progress: {},
      } as AdminData['trainings'][number],
      ...data.trainings,
    ],
  }
}

function withDemoDepartmentAdmin(data: AdminData): AdminData {
  if (data.people.some((p) => p.id === DEMO_DEPARTMENT_ADMIN_ID)) return data
  return {
    ...data,
    people: [
      ...data.people,
      {
        id: DEMO_DEPARTMENT_ADMIN_ID,
        name: departmentAdminUser.name,
        email: departmentAdminUser.email,
        phone: departmentAdminUser.phone,
        role: 'Department Admin',
        status: 'Active',
        department: 'Enterprise',
        designation: 'Enterprise Training Lead',
        groupIds: [],
        createdAt: '2026-01-12',
      },
    ],
  }
}

function withDemoLearner(data: AdminData): AdminData {
  if (data.people.some((p) => p.id === DEMO_LEARNER_ID)) return data
  return {
    ...data,
    people: [
      {
        id: DEMO_LEARNER_ID,
        name: currentUser.name,
        email: currentUser.email,
        phone: currentUser.phone,
        role: 'Participant',
        status: 'Active',
        department: 'Agent Relations',
        designation: currentUser.role,
        groupIds: [...LEARNER_GROUP_IDS],
        createdAt: '2026-01-10',
      },
      ...data.people,
    ],
  }
}

export const freshAdminData = () => addSampleTrainings(withDemoLearner(seedAdminData()))

/** Restore the two seeded pending-request examples (r1 and r5) so the admin always has 2 pending requests to review. */
const PENDING_REQUEST_SAMPLE_MIGRATION_KEY = 'mpesa-learning:pending-request-samples:v2'
function withPendingRequestSamples(data: AdminData): AdminData {
  try {
    const pendingCount = data.requests.filter((r) => r.status === 'PENDING').length
    const alreadyRun = localStorage.getItem(PENDING_REQUEST_SAMPLE_MIGRATION_KEY) === 'done'
    if (alreadyRun && pendingCount >= 2) return data

    const samples = new Map(seedAdminData().requests.filter((request) => request.id === 'r1' || request.id === 'r5').map((request) => [request.id, request]))
    let changed = false
    const requests = data.requests.map((request) => {
      const sample = samples.get(request.id)
      if (!sample || request.status === 'PENDING') return request
      changed = true
      return {
        ...request,
        status: 'PENDING' as const,
        trainerId: undefined,
        trainerIds: undefined,
        trainingId: undefined,
        joinLink: undefined,
        rejection: undefined,
        history: sample.history,
      }
    })
    localStorage.setItem(PENDING_REQUEST_SAMPLE_MIGRATION_KEY, 'done')
    return changed ? { ...data, requests } : data
  } catch {
    return data
  }
}

/** Add demo reading assignments once for existing browser profiles that predate assignment samples. */
function withSampleAssignments(data: AdminData): AdminData {
  try {
    if (localStorage.getItem(ASSIGNMENT_SAMPLE_MIGRATION_KEY) === 'done') return data

    const assigned = (material: AdminData['materials'][number]) => !!(material.assignedGroupIds?.length || material.assignedPersonIds?.length)
    const learner = data.people.find((person) => person.id === DEMO_LEARNER_ID)
    const learnerGroups = new Set([...(learner?.groupIds ?? []), ...LEARNER_GROUP_IDS])
    const learnerHasAssignment = (material: AdminData['materials'][number]) =>
      material.assignedPersonIds?.includes(DEMO_LEARNER_ID) || material.assignedGroupIds?.some((id) => learnerGroups.has(id))
    const alreadyAssigned = data.materials.filter(assigned).length
    let remaining = Math.max(0, 3 - alreadyAssigned)
    const samples = new Map(seedAdminData().materials.filter(assigned).map((material) => [material.id, material]))
    let materials = data.materials.map((material) => {
      if (!remaining || assigned(material)) return material
      const sample = samples.get(material.id)
      if (!sample) return material
      remaining -= 1
      return {
        ...material,
        assignedGroupIds: sample.assignedGroupIds,
        assignedPersonIds: sample.assignedPersonIds,
        dueDate: sample.dueDate,
        requiresAck: sample.requiresAck,
        assignedAt: sample.assignedAt,
        assignmentProgress: sample.assignmentProgress,
      }
    })
    if (!materials.some(learnerHasAssignment)) {
      const sample = samples.get('mat1')
      if (sample) {
        materials = materials.map((material) => material.id !== sample.id ? material : {
          ...material,
          assignedGroupIds: [...new Set([...(material.assignedGroupIds ?? []), ...(sample.assignedGroupIds ?? [])])],
          assignedPersonIds: [...new Set([...(material.assignedPersonIds ?? []), DEMO_LEARNER_ID])],
          dueDate: material.dueDate ?? sample.dueDate,
          requiresAck: material.requiresAck ?? sample.requiresAck,
          assignedAt: material.assignedAt ?? sample.assignedAt,
          assignmentProgress: material.assignmentProgress ?? sample.assignmentProgress,
        })
      }
    }
    localStorage.setItem(ASSIGNMENT_SAMPLE_MIGRATION_KEY, 'done')
    const migrated = { ...data, materials }
    // Persist the one-time migration. Otherwise the next read would see the completion
    // marker but load the old assignments from storage and the learner tab would be empty.
    localStorage.setItem(ADMIN_STORAGE_KEY, JSON.stringify(migrated))
    return migrated
  } catch {
    return data
  }
}

const AUDIT_ID_PATTERN = /^AUD-\d{13}-[A-Z0-9]{6}$/i

/** Migrate legacy/mixed audit IDs once into one stable format without changing entity references. */
function withConsistentAuditIds(data: AdminData): AdminData {
  const used = new Set<string>()
  let next = 1
  let changed = false
  const auditLogs = data.auditLogs.map((log) => {
    const currentId = typeof log.id === 'string' ? log.id.toUpperCase() : ''
    if (AUDIT_ID_PATTERN.test(currentId) && !used.has(currentId)) {
      used.add(currentId)
      if (log.id !== currentId) changed = true
      return log.id === currentId ? log : { ...log, id: currentId }
    }
    let id: string
    do {
      const serial = String(next++).padStart(13, '0')
      id = `AUD-${serial}-${serial.slice(-6)}`
    } while (used.has(id))
    used.add(id)
    changed = true
    return { ...log, id }
  })
  if (!changed) return data
  const migrated = { ...data, auditLogs }
  try {
    localStorage.setItem(ADMIN_STORAGE_KEY, JSON.stringify(migrated))
  } catch {
    // Keep normalized IDs in memory when storage is unavailable.
  }
  return migrated
}

export function loadAdminData(): AdminData {
  try {
    const raw = localStorage.getItem(ADMIN_STORAGE_KEY)
    if (raw) return withConsistentAuditIds(withSampleTrainings(withSampleVisibility(withSampleExtraMaterials(withQrDemoTraining(withDemoDepartmentAdmin(withSampleAssignments(withPendingRequestSamples(withDemoLearner(JSON.parse(raw))))))))))
  } catch {
    // Fall through to seed data.
  }
  return withConsistentAuditIds(withSampleTrainings(withSampleVisibility(withSampleExtraMaterials(withQrDemoTraining(withDemoDepartmentAdmin(withSampleAssignments(withPendingRequestSamples(withDemoLearner(seedAdminData())))))))))
}

/** Fired after admin data is saved, so the learner portal can pick up newly scheduled trainings. */
export const ADMIN_SAVED_EVENT = 'mpesa-learning:admin-saved'

export function saveAdminData(data: AdminData) {
  try {
    localStorage.setItem(ADMIN_STORAGE_KEY, JSON.stringify(data))
  } catch {
    // Storage may be unavailable; changes stay in memory.
  }
  window.dispatchEvent(new Event(ADMIN_SAVED_EVENT))
}
