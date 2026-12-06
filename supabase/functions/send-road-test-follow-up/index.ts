// Sends the road test follow up email (congratulations or thank you, with the same Google review invite)
// when staff or the session's instructor clicks the button on a completed road test. Logged to road_test_emails.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors'
import { profileFirstName } from '../_shared/names.ts'

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders })

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  const supabase = createClient(supabaseUrl, serviceKey)

  const jwt = (req.headers.get('Authorization') || '').replace('Bearer ', '')
  const { data: userData, error: userErr } = await supabase.auth.getUser(jwt)
  if (userErr || !userData?.user) return json({ error: 'Unauthorized' }, 401)
  const callerId = userData.user.id

  let body: any
  try { body = await req.json() } catch { return json({ error: 'Invalid JSON' }, 400) }
  const sessionId = body?.sessionId
  if (!sessionId) return json({ error: 'sessionId required' }, 400)

  const { data: session } = await supabase
    .from('sessions')
    .select('id, starts_at, dds_location, session_type, status, student_id, instructor_id')
    .eq('id', sessionId)
    .maybeSingle()
  if (!session) return json({ error: 'Session not found' }, 404)
  if (session.session_type !== 'testing') return json({ error: 'Not a road test' }, 400)

  const { data: roles } = await supabase.from('user_roles').select('role').eq('user_id', callerId)
  const isStaff = (roles || []).some((r: any) => r.role === 'admin' || r.role === 'staff')
  if (!isStaff && session.instructor_id !== callerId) return json({ error: 'Forbidden' }, 403)

  const { data: result } = await supabase
    .from('road_test_results')
    .select('result')
    .eq('session_id', sessionId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (!result) return json({ error: 'Save the road test result first' }, 400)
  const passed = result.result === 'passed'

  const [{ data: student }, { data: instructor }] = await Promise.all([
    supabase.from('profiles').select('email, first_name, last_name, full_name').eq('id', session.student_id).maybeSingle(),
    supabase.from('profiles').select('first_name, last_name, full_name').eq('id', session.instructor_id).maybeSingle(),
  ])
  if (!student?.email) return json({ error: 'Student has no email on file' }, 400)

  const dateLabel = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'long', month: 'long', day: 'numeric' })
    .format(new Date(session.starts_at))
  const testCenter = session.dds_location ? String(session.dds_location).split(' - ')[0].trim() : undefined
  const templateData = {
    recipientName: profileFirstName(student as any),
    passed,
    dateLabel,
    testCenter,
    instructorName: profileFirstName(instructor as any),
  }

  let status = 'sent'
  let errorMessage: string | null = null
  let subject = passed ? 'Congratulations! You passed your road test' : 'Thank you for testing with DrivingKlass'
  try {
    const res = await fetch(`${supabaseUrl}/functions/v1/send-transactional-email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${serviceKey}` },
      body: JSON.stringify({
        templateName: 'road-test-passed',
        recipientEmail: student.email,
        // One per click: a deliberate resend from the button goes out again.
        idempotencyKey: `road-test-follow-up-${sessionId}-${Date.now()}`,
        templateData,
      }),
    })
    if (!res.ok) {
      status = 'failed'
      errorMessage = `HTTP ${res.status}: ${await res.text()}`
    } else {
      const payload = await res.json().catch(() => ({}))
      if (payload?.subject) subject = payload.subject
    }
  } catch (e: any) {
    status = 'failed'
    errorMessage = e?.message || String(e)
  }

  await supabase.from('road_test_emails').insert({
    session_id: sessionId,
    recipient_type: 'student',
    recipient_email: student.email,
    subject,
    body: JSON.stringify(templateData),
    status,
    error_message: errorMessage,
  })

  if (status !== 'sent') return json({ error: errorMessage || 'Send failed' }, 502)
  return json({ ok: true, passed, recipient: student.email })
})
