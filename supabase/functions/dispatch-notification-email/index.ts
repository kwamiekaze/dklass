// Dispatch an email for a freshly inserted notification (if the user enabled it).
// Called by a DB trigger via pg_net.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { greetingName, profileFirstName } from '../_shared/names.ts'

const corsHeaders = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' }

// Only notification types that should produce an outbound email map here.
// session_completed and session_rescheduled intentionally do NOT trigger
// the "lesson-scheduled" template — that caused stale "New lesson scheduled"
// emails to be sent for past lessons when they were marked complete.
const TYPE_TO_PREF: Record<string, string> = {
  session_created: 'lesson_scheduled',
  session_assigned: 'lesson_scheduled',
  schedule: 'lesson_scheduled',
  session_cancelled: 'lesson_cancelled',
  report_card: 'report_card',
  report_card_posted: 'report_card',
  session_partially_completed: 'lesson_scheduled',
  sessions_batch_scheduled: 'lesson_scheduled',
}

function fmtLongDate(iso: string) {
  try {
    return new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'America/New_York' }).format(new Date(iso))
  } catch { return '' }
}

function fmtDateTime(iso: string) {
  try {
    const d = new Date(iso)
    const date = new Intl.DateTimeFormat('en-US', { month: 'short', day: '2-digit', year: 'numeric', timeZone: 'America/New_York' }).format(d)
    const time = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'America/New_York' }).format(d)
    return { date, time }
  } catch { return { date: '', time: '' } }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders })
  try {
    const { notification_id } = await req.json()
    if (!notification_id) return new Response(JSON.stringify({ error: 'notification_id required' }), { status: 400 })

    const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

    const { data: notif } = await supabase.from('notifications').select('*').eq('id', notification_id).maybeSingle()
    if (!notif) return new Response(JSON.stringify({ skip: 'no notification' }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

    const prefKey = TYPE_TO_PREF[notif.type]
    if (!prefKey) return new Response(JSON.stringify({ skip: 'no pref mapping' }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

    const { data: profile } = await supabase.from('profiles')
      .select('id,email,full_name,first_name,email_prefs')
      .eq('id', notif.user_id).maybeSingle()
    if (!profile?.email) return new Response(JSON.stringify({ skip: 'no email' }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
    const prefs = (profile.email_prefs as any) || {}
    if (prefs[prefKey] === false) return new Response(JSON.stringify({ skip: 'pref off' }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

    const recipientName = profileFirstName(profile as any)

    let templateName = ''
    let templateData: Record<string, any> = { recipientName }

    const isPartial = notif.type === 'session_partially_completed'
    const isBatch = notif.type === 'sessions_batch_scheduled'
    const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

    if (isBatch) {
      // One email listing every session created together by create_sessions_batch_admin.
      if (!notif.session_id) return json({ skip: 'no session' })
      const { data: first } = await supabase.from('sessions').select('batch_id').eq('id', notif.session_id).maybeSingle()
      if (!first?.batch_id) return json({ skip: 'no batch' })
      const { data: rows } = await supabase.from('sessions').select('*')
        .eq('batch_id', first.batch_id).in('status', ['scheduled', 'pending'])
        .gt('starts_at', new Date().toISOString())
        .order('starts_at', { ascending: true })
      const list = rows || []
      if (!list.length) return json({ skip: 'no upcoming sessions' })
      const s0 = list[0]
      const audience = notif.user_id === s0.student_id ? 'student' : (notif.user_id === s0.instructor_id ? 'instructor' : 'admin')
      const pending = list.every((s: any) => s.status === 'pending')
      // Pending holds only email the student (same as single pending slots).
      if (pending && audience !== 'student') return json({ skip: 'pending batch, not student' })
      const shown = pending ? list : list.filter((s: any) => s.status === 'scheduled')
      const { data: stud } = await supabase.from('profiles').select('first_name,full_name').eq('id', s0.student_id).maybeSingle()
      const { data: inst } = await supabase.from('profiles').select('first_name,full_name').eq('id', s0.instructor_id).maybeSingle()
      templateName = 'lessons-scheduled-batch'
      templateData = {
        ...templateData,
        audience,
        pending,
        instructorName: profileFirstName(inst as any),
        studentName: profileFirstName(stud as any),
        pickupAddress: s0.pickup_address || undefined,
        dropoffAddress: s0.dropoff_address || undefined,
        note: (audience === 'student' ? s0.note_for_student : s0.note_for_instructor) || undefined,
        sessions: shown.map((s: any) => ({
          dateLabel: fmtLongDate(s.starts_at),
          timeLabel: fmtDateTime(s.starts_at).time,
          durationMinutes: s.duration_minutes,
          sessionType: s.session_type === 'testing' ? 'testing' : 'driving',
          pickupTimeLabel: s.pickup_time ? fmtDateTime(s.pickup_time).time : undefined,
          ddsLocation: s.dds_location || undefined,
        })),
      }
    } else if (isPartial) {
      if (!notif.session_id) return new Response(JSON.stringify({ skip: 'no session' }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
      const { data: s } = await supabase.from('sessions').select('*').eq('id', notif.session_id).maybeSingle()
      if (!s) return new Response(JSON.stringify({ skip: 'session missing' }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
      // Only the student gets the partially-complete email.
      if (notif.user_id !== s.student_id) return new Response(JSON.stringify({ skip: 'not student' }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
      const { date, time } = fmtDateTime(s.starts_at)
      const { data: inst } = await supabase.from('profiles').select('first_name,full_name').eq('id', s.instructor_id).maybeSingle()
      const { data: stud } = await supabase.from('profiles').select('first_name,full_name').eq('id', s.student_id).maybeSingle()
      templateName = 'lesson-partially-completed'
      templateData = {
        ...templateData,
        audience: 'student',
        dateLabel: date,
        timeLabel: time,
        instructorName: profileFirstName(inst as any),
        studentName: profileFirstName(stud as any),
        minutesCompleted: s.actual_minutes ?? s.duration_minutes ?? undefined,
        scheduledMinutes: s.duration_minutes ?? undefined,
        reason: s.partial_reason || undefined,
      }
    } else if (prefKey === 'lesson_scheduled' || prefKey === 'lesson_cancelled') {
      if (!notif.session_id) return new Response(JSON.stringify({ skip: 'no session' }), { status: 200 })
      const { data: s } = await supabase.from('sessions').select('*').eq('id', notif.session_id).maybeSingle()
      if (!s) return new Response(JSON.stringify({ skip: 'session missing' }), { status: 200 })
      // Defense-in-depth: never send a "lesson scheduled" reminder for a lesson
      // whose start time is already in the past, or for a session that is no
      // longer in the 'scheduled' state (completed/cancelled/etc).
      if (prefKey === 'lesson_scheduled') {
        const startsAt = s.starts_at ? new Date(s.starts_at).getTime() : 0
        if (!startsAt || startsAt < Date.now()) {
          return new Response(JSON.stringify({ skip: 'starts_at in past' }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
        }
        if (s.status && s.status !== 'scheduled') {
          return new Response(JSON.stringify({ skip: `session status ${s.status}` }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
        }
      }
      const { date, time } = fmtDateTime(s.starts_at)
      const { data: stud } = await supabase.from('profiles').select('first_name,full_name').eq('id', s.student_id).maybeSingle()
      const { data: inst } = await supabase.from('profiles').select('first_name,full_name').eq('id', s.instructor_id).maybeSingle()
      const audience = notif.user_id === s.student_id ? 'student' : (notif.user_id === s.instructor_id ? 'instructor' : 'admin')
      templateData = {
        ...templateData,
        audience,
        dateLabel: date,
        timeLabel: time,
        durationMinutes: s.duration_minutes,
        instructorName: profileFirstName(inst as any),
        studentName: profileFirstName(stud as any),
        pickupAddress: s.pickup_address || undefined,
        reason: s.cancellation_reason || undefined,
        cancelledBy: s.cancelled_by_role || undefined,
        penaltyApplied: !!s.cancel_penalty_applied,
      }
      templateName = prefKey === 'lesson_cancelled' ? 'lesson-cancelled' : 'lesson-scheduled'
    } else if (prefKey === 'report_card') {
      templateName = 'report-card-submitted'
      if (notif.report_card_id) {
        const { data: rc } = await supabase.from('report_cards')
          .select('session_id,instructor_id,public_share_slug,public_access_code,is_public')
          .eq('id', notif.report_card_id).maybeSingle()
        if (rc) {
          const { data: inst } = await supabase.from('profiles').select('first_name,full_name').eq('id', rc.instructor_id).maybeSingle()
          templateData.instructorName = profileFirstName(inst as any)
          if (rc.is_public && rc.public_share_slug) {
            const siteUrl = Deno.env.get('SITE_URL') || 'https://drivingklass.com'
            templateData.publicUrl = `${siteUrl}/report/public/${rc.public_share_slug}`
          }
          if (rc.public_access_code) templateData.accessCode = rc.public_access_code
          if (rc.session_id) {
            const { data: s } = await supabase.from('sessions').select('starts_at').eq('id', rc.session_id).maybeSingle()
            if (s?.starts_at) templateData.dateLabel = fmtDateTime(s.starts_at).date
          }
        }
      }
    }

    if (!templateName) return new Response(JSON.stringify({ skip: 'no template' }), { status: 200 })

    // Invoke send function with service-role auth
    const res = await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/send-transactional-email`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndmdWFkdWRxdGNtcGRiZ3RnYXpoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjcxOTI0MzMsImV4cCI6MjA4Mjc2ODQzM30.5aVbC2cnmJqVmiuO9wiJU3zQyLByWKhT2z8UHBp6_-Y`,
      },
      body: JSON.stringify({
        templateName,
        recipientEmail: profile.email,
        idempotencyKey: `notif-${notif.id}`,
        templateData,
      }),
    })
    const out = await res.json().catch(() => ({}))
    return new Response(JSON.stringify({ ok: true, send: out }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
  } catch (e) {
    console.error(e)
    return new Response(JSON.stringify({ error: String(e) }), { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
  }
})
