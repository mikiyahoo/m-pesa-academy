export type BannerTheme = 'red' | 'fayda' | 'green' | 'optimization' | 'merchant' | 'dark'

/** One page of a module presentation, rendered by the lesson viewer. */
export type Slide = {
  title: string
  bullets: string[]
}

export type Module = {
  id: string
  title: string
  minutes: number
  /** Documents need a minimum viewing time before they can be marked complete; videos complete when watched (TE-3.1). */
  kind: 'document' | 'video'
  /** Optional module the admin unlocked: it can be skipped and never blocks progress. */
  skippable?: boolean
  /** From a journey that doesn't need to be taken in order: opens straight away and blocks nothing. */
  unordered?: boolean
  /** Additional material picked for this training (outside the journey): optional and open any time. */
  extra?: boolean
  /** Category the admin gave this additional material, e.g. Job aids. */
  extraCategory?: string
  /** Set when the module's journey is locked for this learner; the text says why. */
  lockedReason?: string
  /** Video lesson streamed by the player (sample files under /public/trainings, TE-3.2). */
  video?: string
  /** A video uploaded from the admin's computer, kept in this browser's file storage. */
  videoFileId?: string
  /** YouTube / Vimeo / Stream link played inside the portal with the provider's own player. */
  embed?: { src: string; label: string }
  /** Source deck offered for download next to the in-app slides (sample file under /public/trainings). */
  deck?: string
  /** Presentation pages shown by the lesson viewer for document modules. */
  slides?: Slide[]
  /** Groups allowed to download the deck (D4); unset = everyone enrolled. Videos never download. */
  downloadGroupIds?: string[]
}

export type QuizQuestion = {
  id: string
  question: string
  options: string[]
  answer: number
  /** Show this question's options in a different order each attempt, whatever the quiz setting. */
  shuffleOptions?: boolean
}

/** Learner quiz rules (Q07): time limit, attempt cap and option shuffling. */
export type QuizSettings = {
  timeLimitMinutes?: number
  maxAttempts?: number
  shuffle?: boolean
}

export type Training = {
  /** Q&A discussion for this training; unset means on. */
  discussionsEnabled?: boolean
  id: string
  title: string
  trainer: string
  date: string // YYYY-MM-DD
  startTime: string // HH:mm
  endTime: string // HH:mm
  venue: string
  /** Microsoft Teams join link for live sessions. */
  teamsJoinUrl?: string
  /** The trainer has opened check-in (QR on screen) for this session. */
  checkInOpen?: boolean
  /** Recording of a held session, streamed in the portal when the trainer shares it. */
  recording?: string
  category: string
  banner: BannerTheme
  /** Cover photo under /public; when set it replaces the drawn banner. */
  cover?: string
  bannerTitle?: string
  description: string
  modules: Module[]
  quiz: QuizQuestion[]
  quizSettings?: QuizSettings
  /** Open to guests and external users, not only to people invited to it. */
  isPublic?: boolean
  /** When the trainer last reset this learner's quiz attempts (admin-scheduled trainings). */
  attemptsResetAt?: string
}

/** Post-training feedback (TA-4.1, TE-4.1, URS 2.6). Likert scores are 1 (strongly disagree) to 5. */
export type FeedbackSubmission = {
  likert: number[]
  recommend: boolean
  comment: string
  anonymous: boolean
  submittedAt: string
}

export type CheckInMethod = 'qr' | 'link' | 'manual' | 'teams'

export type TrainingProgress = {
  completedModules: string[]
  quizScore?: number
  /** Quiz attempts used against the maxAttempts cap (Q07). */
  attempts?: number
  attended?: boolean
  /** When and how the trainee checked in (TE-5.1); compared with the start time for Present / Late. */
  checkInAt?: string
  checkInMethod?: CheckInMethod
  feedback?: FeedbackSubmission
  completedAt?: string
  /** The reset already applied to this progress (see Training.attemptsResetAt). */
  attemptsResetAt?: string
}

export type AttendanceMark = 'Present' | 'Late' | 'Absent' | 'Not yet'

export type ProgressStatus = 'Completed' | 'In Progress' | 'Not Started'
export type SessionStatus = 'Active' | 'Upcoming' | 'Completed'

export type User = {
  name: string
  email: string
  phone: string
  role: string
}
