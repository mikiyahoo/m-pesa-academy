import { AlertCircle, Briefcase, Check, Loader2, UserRound } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { loadAdminData, saveAdminData } from '../../admin/storage'
import { REGIONS } from '../../admin/temporary'
import type { Person } from '../../admin/types'
import { SelectMenu } from '../../components/Pickers'
import { cn } from '../../lib/utils'
import { useAuth } from '../../store/Auth'
import { AuthShell } from './AuthShell'

type AccountType = 'personal' | 'business'

/**
 * First-login prompt for details the sign-up or invite didn't provide (TE-1.1), in two parts:
 * personal details everyone gives, then business details only for people learning for a business.
 */
export function ProfileSetup({ person, onDone }: { person: Person; onDone: () => void }) {
  const { user, updateUser, logout } = useAuth()
  const [type, setType] = useState<AccountType | ''>(person.accountType ?? '')
  const [form, setForm] = useState({
    // Typed as the 9 digits after +251.
    phone: (person.phone ?? '').replace(/\D/g, '').replace(/^(251|0)/, ''),
    region: person.region ?? '',
    organization: person.organization ?? '',
    team: person.team ?? '',
    // Guests are filed under "External" until they give a department of their own.
    department: person.department && person.department !== 'External' ? person.department : '',
    designation: person.designation ?? '',
  })
  const [tried, setTried] = useState(false)
  const [saving, setSaving] = useState(false)
  const set = (key: keyof typeof form, value: string) => setForm((f) => ({ ...f, [key]: value }))

  const phoneOk = /^[79]\d{8}$/.test(form.phone)
  const bad = {
    phone: !phoneOk,
    region: !form.region,
    type: !type,
    organization: type === 'business' && !form.organization.trim(),
    team: type === 'business' && !form.team.trim(),
  }
  const show = (k: keyof typeof bad) => tried && bad[k]

  const submit = (e: FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (Object.values(bad).some(Boolean)) return
    setSaving(true)
    const business = type === 'business'
    const next: Partial<Person> = {
      phone: `0${form.phone}`,
      region: form.region,
      accountType: type as AccountType,
      designation: form.designation.trim() || undefined,
      organization: business ? form.organization.trim() : undefined,
      team: business ? form.team.trim() : undefined,
      ...(business && form.department.trim() ? { department: form.department.trim() } : {}),
    }
    const data = loadAdminData()
    saveAdminData({ ...data, people: data.people.map((p) => (p.id === person.id ? { ...p, ...next } : p)) })
    const role = business ? [form.designation.trim() || form.team.trim(), form.organization.trim()].filter(Boolean).join(' · ') : form.designation.trim() || 'Personal learner'
    updateUser({ ...user, role })
    setTimeout(onDone, 300)
  }

  const input = (isBad?: boolean) => cn('w-full rounded-xl border px-3 py-2.5 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100', isBad ? 'border-brand-500' : 'border-zinc-200')
  const required = <span className="text-brand-600">*</span>
  const optional = <span className="font-normal text-zinc-400">(optional)</span>

  return (
    <AuthShell>
      <span className="grid size-12 place-items-center rounded-xl bg-brand-50 text-brand-600">
        <UserRound className="size-6" />
      </span>
      <h2 className="mt-5 text-2xl font-bold tracking-tight">Complete your profile</h2>
      <p className="mt-1 text-sm text-zinc-600">These details appear on your attendance records and certificates. You only need to do this once.</p>

      <form onSubmit={submit} className="mt-6 space-y-6" noValidate>
        {/* 1. Personal */}
        <Section step={1} title="Personal details">
          <div className="rounded-xl bg-zinc-50 px-3 py-2.5 text-sm">
            <p className="font-semibold text-zinc-900">{person.name}</p>
            <p className="text-zinc-500">{person.email}</p>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="profile-phone" className="text-sm font-medium text-zinc-700">
                Mobile number {required}
              </label>
              {/* Ethiopian mobiles only: +251 is fixed, the person types the 9 digits after it. */}
              <span className="relative mt-1.5 block">
                <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center border-r border-zinc-200 pr-2.5 pl-3 text-sm font-semibold text-zinc-700">+251</span>
                <input
                  id="profile-phone"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  maxLength={9}
                  value={form.phone}
                  onChange={(e) => set('phone', e.target.value.replace(/\D/g, '').replace(/^0+/, '').slice(0, 9))}
                  placeholder="9XX XXX XXX"
                  aria-invalid={show('phone')}
                  className={cn(input(show('phone')), 'pl-[4.25rem] tracking-wide')}
                />
              </span>
              {show('phone') && <FieldError>{form.phone ? 'Enter the 9 digits after +251, starting with 9 or 7.' : 'Required'}</FieldError>}
            </div>
            <div>
              <label htmlFor="profile-region" className="text-sm font-medium text-zinc-700">
                Region {required}
              </label>
              <div className="mt-1.5">
                <SelectMenu id="profile-region" value={form.region} onChange={(e) => set('region', e.target.value)} aria-invalid={show('region')} className={cn(input(show('region')), 'bg-surface')}>
                  <option value="">Choose your region…</option>
                  {REGIONS.map((r) => (
                    <option key={r}>{r}</option>
                  ))}
                </SelectMenu>
              </div>
              {show('region') && <FieldError>Required</FieldError>}
            </div>
          </div>
        </Section>

        {/* 2. Personal or business */}
        <Section step={2} title="How will you use the Academy?">
          <div role="radiogroup" aria-label="Account type" className="grid grid-cols-2 gap-3">
            {(
              [
                { value: 'personal', icon: UserRound, label: 'Personal', hint: 'Learning for myself' },
                { value: 'business', icon: Briefcase, label: 'Business', hint: 'For my organization' },
              ] as const
            ).map((o) => {
              const on = type === o.value
              return (
                <button
                  key={o.value}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => setType(o.value)}
                  className={cn('relative flex flex-col items-start gap-1 rounded-xl border-2 p-3 text-left transition', on ? 'border-brand-600 bg-brand-50/60' : show('type') ? 'border-brand-300' : 'border-zinc-200 hover:border-zinc-300')}
                >
                  <o.icon className={cn('size-5', on ? 'text-brand-600' : 'text-zinc-500')} />
                  <span className="text-sm font-semibold text-zinc-900">{o.label}</span>
                  <span className="text-xs text-zinc-500">{o.hint}</span>
                  {on && (
                    <span className="absolute top-2.5 right-2.5 grid size-5 place-items-center rounded-full bg-brand-600 text-white">
                      <Check className="size-3" strokeWidth={3} />
                    </span>
                  )}
                </button>
              )
            })}
          </div>
          {show('type') && <FieldError>Choose personal or business.</FieldError>}

          {type === 'personal' && (
            <div>
              <label htmlFor="profile-designation" className="text-sm font-medium text-zinc-700">
                Occupation {optional}
              </label>
              <input id="profile-designation" value={form.designation} onChange={(e) => set('designation', e.target.value)} placeholder="e.g. Shop owner, student" className={cn(input(), 'mt-1.5')} />
            </div>
          )}

          {type === 'business' && (
            <div className="grid grid-cols-1 gap-4 rounded-xl border border-zinc-200 p-4 sm:grid-cols-2">
              <p className="text-xs font-semibold tracking-wide text-zinc-500 uppercase sm:col-span-2">Business details</p>
              <div className="sm:col-span-2">
                <label htmlFor="profile-organization" className="text-sm font-medium text-zinc-700">
                  Organization {required}
                </label>
                <input id="profile-organization" value={form.organization} onChange={(e) => set('organization', e.target.value)} placeholder="e.g. Abebe Trading PLC" aria-invalid={show('organization')} className={cn(input(show('organization')), 'mt-1.5')} />
                {show('organization') && <FieldError>Required</FieldError>}
              </div>
              <div>
                <label htmlFor="profile-team" className="text-sm font-medium text-zinc-700">
                  Team {required}
                </label>
                <input id="profile-team" value={form.team} onChange={(e) => set('team', e.target.value)} placeholder="e.g. Customer service" aria-invalid={show('team')} className={cn(input(show('team')), 'mt-1.5')} />
                {show('team') && <FieldError>Required</FieldError>}
              </div>
              <div>
                <label htmlFor="profile-department" className="text-sm font-medium text-zinc-700">
                  Department {optional}
                </label>
                <input id="profile-department" value={form.department} onChange={(e) => set('department', e.target.value)} placeholder="e.g. Operations" className={cn(input(), 'mt-1.5')} />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="profile-role" className="text-sm font-medium text-zinc-700">
                  Your role {optional}
                </label>
                <input id="profile-role" value={form.designation} onChange={(e) => set('designation', e.target.value)} placeholder="e.g. Branch supervisor" className={cn(input(), 'mt-1.5')} />
              </div>
            </div>
          )}
        </Section>

        <button disabled={saving} className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-600 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-700 disabled:opacity-70">
          {saving && <Loader2 className="size-4 animate-spin" />} Save and continue
        </button>
        <button type="button" onClick={() => logout()} className="w-full text-center text-sm text-zinc-500 hover:text-zinc-800">
          Sign out
        </button>
      </form>
    </AuthShell>
  )
}

function Section({ step, title, children }: { step: number; title: string; children: ReactNode }) {
  return (
    <section className="space-y-4">
      <h3 className="flex items-center gap-2 text-sm font-bold text-zinc-900">
        <span className="grid size-6 place-items-center rounded-full bg-brand-600 text-xs text-white">{step}</span>
        {title}
      </h3>
      {children}
    </section>
  )
}

function FieldError({ children }: { children: ReactNode }) {
  return (
    <span className="mt-1 flex items-center gap-1 text-xs text-brand-700">
      <AlertCircle className="size-3.5" /> {children}
    </span>
  )
}
