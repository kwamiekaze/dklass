/// <reference types="npm:@types/react@18.3.1" />
import * as React from 'npm:react@18.3.1'
import { Body, Button, Container, Head, Heading, Html, Preview, Text, Section } from 'npm:@react-email/components@0.0.22'
import type { TemplateEntry } from './registry.ts'
import { brand, SITE, SITE_URL } from './_shared.ts'

// Sent to the student when a road test is marked completed with a passing result.
// Copy is written without dashes on purpose.
export const GOOGLE_REVIEW_URL = 'https://g.page/r/CRABMUtSlA6IEBE/review/'

interface Props {
  recipientName?: string
  dateLabel?: string
  testCenter?: string
  instructorName?: string
  reviewUrl?: string
}

const Email = ({ recipientName, dateLabel, testCenter, instructorName, reviewUrl = GOOGLE_REVIEW_URL }: Props) => {
  const where = [dateLabel ? `on ${dateLabel}` : '', testCenter ? `at the ${testCenter} DDS` : ''].filter(Boolean).join(' ')
  return (
    <Html>
      <Head />
      <Preview>Congratulations, you passed your road test! 🎉</Preview>
      <Body style={brand.main}>
        <Container style={brand.container}>
          <Heading style={brand.h1}>Congratulations, you passed! 🎉</Heading>
          <Text style={brand.text}>Hi {recipientName || 'there'},</Text>
          <Text style={brand.text}>
            You passed your road test{where ? ` ${where}` : ''}. Everyone at {SITE} is so proud of you. This is a big milestone, and you earned it.
          </Text>
          <Text style={brand.text}>
            As you start driving on your own, please remember to stay focused, follow the speed limit and buckle up every time. Drive safe!
          </Text>
          <Section style={brand.card}>
            <Text style={{ ...brand.text, fontWeight: 'bold', margin: '0 0 8px' }}>Would you share your experience?</Text>
            <Text style={{ ...brand.text, margin: '0 0 12px' }}>
              {SITE} is locally owned, and we grow through the experiences our students and families share rather than paid advertising.
              If you have a moment, we would truly appreciate a Google review{instructorName ? ` about your time with ${instructorName}` : ''}.
              Your words help future students and parents feel confident choosing us.
            </Text>
            <Button style={brand.button} href={reviewUrl}>⭐ Leave a Google Review</Button>
          </Section>
          <Text style={brand.text}>Thank you for letting us be part of your journey. Congratulations again!</Text>
          <Text style={brand.text}>With pride,<br />The {SITE} Team</Text>
          <Text style={brand.footer}>{SITE} • {SITE_URL}</Text>
        </Container>
      </Body>
    </Html>
  )
}

export const template = {
  component: Email,
  subject: (d: Props) => `Congratulations${d?.recipientName ? `, ${d.recipientName}` : ''}! You passed your road test 🎉`,
  displayName: 'Road Test Passed',
  previewData: {
    recipientName: 'Kwamie',
    dateLabel: 'Saturday, December 5',
    testCenter: 'Carrollton',
    instructorName: 'Quamie',
  },
} satisfies TemplateEntry
