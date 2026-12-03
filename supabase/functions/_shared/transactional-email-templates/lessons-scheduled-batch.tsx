/// <reference types="npm:@types/react@18.3.1" />
import * as React from 'npm:react@18.3.1'
import { Body, Button, Container, Head, Heading, Html, Preview, Text, Section } from 'npm:@react-email/components@0.0.22'
import type { TemplateEntry } from './registry.ts'
import { brand, SITE, SITE_URL, SUPPORT_PHONE } from './_shared.ts'

interface Item {
  dateLabel: string
  timeLabel: string
  durationMinutes?: number
  sessionType?: 'driving' | 'testing'
  pickupTimeLabel?: string
  ddsLocation?: string
}

interface Props {
  recipientName?: string
  audience?: 'student' | 'instructor' | 'admin'
  pending?: boolean
  instructorName?: string
  studentName?: string
  sessions?: Item[]
  pickupAddress?: string
  dropoffAddress?: string
  note?: string
  portalUrl?: string
  paymentUrl?: string
}

function durLabel(m?: number) {
  if (!m) return ''
  const h = Math.floor(m / 60), r = m % 60
  return h && r ? `${h} hr ${r} min` : h ? `${h} hr${h > 1 ? 's' : ''}` : `${r} min`
}

const line = { ...brand.text, margin: '0 0 4px' }
const sub = { ...brand.muted, margin: '0' }

const Email = ({
  recipientName,
  audience = 'student',
  pending = false,
  instructorName,
  studentName,
  sessions = [],
  pickupAddress,
  dropoffAddress,
  note,
  portalUrl = `${SITE_URL}/login`,
  paymentUrl = `${SITE_URL}/bookaklass`,
}: Props) => {
  const n = sessions.length
  const noun = n === 1 ? 'session' : 'sessions'
  const intro = audience === 'student'
    ? pending
      ? `We're holding ${n} ${noun} for you${instructorName ? ` with ${instructorName}` : ''}. They are not confirmed until payment is made.`
      : `${n} ${noun} ${n === 1 ? 'has' : 'have'} been scheduled for you${instructorName ? ` with ${instructorName}` : ''}.`
    : `${n} ${noun} ${n === 1 ? 'has' : 'have'} been assigned to you${studentName ? ` with ${studentName}` : ''}.`
  return (
    <Html>
      <Head />
      <Preview>{pending ? `${n} ${noun} held for you` : `${n} ${noun} scheduled`}{sessions[0] ? `, starting ${sessions[0].dateLabel}` : ''}</Preview>
      <Body style={brand.main}>
        <Container style={brand.container}>
          <Heading style={brand.h1}>{pending ? 'Your sessions are on hold' : audience === 'student' ? 'Your sessions are scheduled' : 'New sessions assigned'}</Heading>
          <Text style={brand.text}>Hi {recipientName || 'there'},</Text>
          <Text style={brand.text}>{intro}</Text>
          <Section style={brand.card}>
            {sessions.map((s, i) => (
              <div key={i} style={{ padding: i ? '10px 0 0' : '0', margin: i ? '10px 0 0' : '0', borderTop: i ? '1px solid #e7e2cf' : 'none' }}>
                <Text style={line}><strong>{s.dateLabel}</strong> at {s.timeLabel}</Text>
                <Text style={sub}>
                  {[s.sessionType === 'testing' ? 'Road Test' : 'Driving Session', durLabel(s.durationMinutes)].filter(Boolean).join(' • ')}
                </Text>
                {s.sessionType === 'testing' && s.pickupTimeLabel ? <Text style={sub}>Pickup at {s.pickupTimeLabel}</Text> : null}
                {s.sessionType === 'testing' && s.ddsLocation ? <Text style={sub}>DDS: {s.ddsLocation}</Text> : null}
              </div>
            ))}
          </Section>
          {pickupAddress || dropoffAddress ? (
            <Section style={{ margin: '0 0 16px' }}>
              {pickupAddress ? <Text style={line}><strong>Pickup:</strong> {pickupAddress}</Text> : null}
              {dropoffAddress && dropoffAddress !== pickupAddress ? <Text style={line}><strong>Drop-off:</strong> {dropoffAddress}</Text> : null}
            </Section>
          ) : null}
          {note ? <Text style={brand.text}><strong>Note:</strong> {note}</Text> : null}
          {pending ? (
            <>
              <Text style={brand.text}>
                <strong>Please note:</strong> Dates and times may change until payment is made. Complete your payment to lock these in.
              </Text>
              <Button style={brand.button} href={paymentUrl}>Make a Payment</Button>
            </>
          ) : (
            <Button style={brand.button} href={portalUrl}>View in portal</Button>
          )}
          <Text style={{ ...brand.muted, marginTop: '16px' }}>Questions? Call us at {SUPPORT_PHONE}.</Text>
          <Text style={brand.footer}>{SITE} • {SITE_URL}</Text>
        </Container>
      </Body>
    </Html>
  )
}

export const template = {
  component: Email,
  subject: (d: Props) => {
    const n = d?.sessions?.length || 0
    const noun = n === 1 ? 'session' : 'sessions'
    if (d?.pending) return `Action Needed: ${n} DrivingKlass ${noun} held for you`
    return d?.audience === 'student' ? `Your ${n} DrivingKlass ${noun} ${n === 1 ? 'is' : 'are'} scheduled` : `${n} new ${noun} assigned${d?.studentName ? ` with ${d.studentName}` : ''}`
  },
  displayName: 'Lessons Scheduled (Batch)',
  previewData: {
    recipientName: 'Alex',
    audience: 'student',
    instructorName: 'Coach Kim',
    pickupAddress: '123 Peachtree St, Atlanta, GA',
    sessions: [
      { dateLabel: 'Mon, Dec 14, 2026', timeLabel: '3:00 PM', durationMinutes: 120, sessionType: 'driving' },
      { dateLabel: 'Wed, Dec 16, 2026', timeLabel: '3:00 PM', durationMinutes: 120, sessionType: 'driving' },
      { dateLabel: 'Sat, Dec 19, 2026', timeLabel: '10:00 AM', durationMinutes: 90, sessionType: 'driving' },
    ],
  },
} satisfies TemplateEntry
