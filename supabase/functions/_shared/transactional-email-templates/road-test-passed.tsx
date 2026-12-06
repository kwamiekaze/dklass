/// <reference types="npm:@types/react@18.3.1" />
import * as React from 'npm:react@18.3.1'
import { Body, Button, Container, Head, Heading, Html, Preview, Text, Section } from 'npm:@react-email/components@0.0.22'
import type { TemplateEntry } from './registry.ts'
import { brand, SITE, SITE_URL } from './_shared.ts'

// Road test follow up, sent by staff or the instructor with the "Send email" button on a completed road test.
// The Google review invite is identical whether the student passed or not, so reviews are never
// requested only from happy students (Google's review policy). Copy is written without dashes on purpose.
export const GOOGLE_REVIEW_URL = 'https://g.page/r/CRABMUtSlA6IEBE/review/'

interface Props {
  recipientName?: string
  passed?: boolean
  dateLabel?: string
  testCenter?: string
  instructorName?: string
  reviewUrl?: string
}

const Email = ({ recipientName, passed = true, dateLabel, testCenter, instructorName, reviewUrl = GOOGLE_REVIEW_URL }: Props) => {
  const where = [dateLabel ? `on ${dateLabel}` : '', testCenter ? `at the ${testCenter} DDS` : ''].filter(Boolean).join(' ')
  return (
    <Html>
      <Head />
      <Preview>{passed ? 'Congratulations, you passed your road test! 🎉' : 'Thank you for taking your road test with us'}</Preview>
      <Body style={brand.main}>
        <Container style={brand.container}>
          <Heading style={brand.h1}>{passed ? 'Congratulations, you passed! 🎉' : 'Thank you for testing with us'}</Heading>
          <Text style={brand.text}>Hi {recipientName || 'there'},</Text>
          {passed ? (
            <>
              <Text style={brand.text}>
                You passed your road test{where ? ` ${where}` : ''}. Everyone at {SITE} is so proud of you. This is a big milestone, and you earned it.
              </Text>
              <Text style={brand.text}>
                As you start driving on your own, please remember to stay focused, follow the speed limit and buckle up every time. Drive safe!
              </Text>
            </>
          ) : (
            <>
              <Text style={brand.text}>
                Thank you for taking your road test{where ? ` ${where}` : ''}. Road tests can be tough, and many great drivers need more than one try.
                We are proud of the work you put in.
              </Text>
              <Text style={brand.text}>
                We are here to help you get ready for your next attempt. Reach out anytime and we will set up practice that fits your schedule.
              </Text>
            </>
          )}
          <Section style={brand.card}>
            <Text style={{ ...brand.text, fontWeight: 'bold', margin: '0 0 8px' }}>Would you share your experience?</Text>
            <Text style={{ ...brand.text, margin: '0 0 12px' }}>
              {SITE} is locally owned, and we grow through the experiences our students and families share rather than paid advertising.
              If you have a moment, we would truly appreciate an honest Google review{instructorName ? ` about your time with ${instructorName}` : ''}.
              Your words help future students and parents choose the right driving school.
            </Text>
            <Button style={brand.button} href={reviewUrl}>⭐ Leave a Google Review</Button>
          </Section>
          <Text style={brand.text}>
            {passed ? 'Thank you for letting us be part of your journey. Congratulations again!' : 'Thank you for letting us be part of your journey. We are cheering you on!'}
          </Text>
          <Text style={brand.text}>{passed ? 'With pride,' : 'With gratitude,'}<br />The {SITE} Team</Text>
          <Text style={brand.footer}>{SITE} • {SITE_URL}</Text>
        </Container>
      </Body>
    </Html>
  )
}

export const template = {
  component: Email,
  subject: (d: Props) => (d?.passed === false
    ? `Thank you for testing with ${SITE}${d?.recipientName ? `, ${d.recipientName}` : ''}`
    : `Congratulations${d?.recipientName ? `, ${d.recipientName}` : ''}! You passed your road test 🎉`),
  displayName: 'Road Test Follow Up',
  previewData: {
    recipientName: 'Kwamie',
    passed: true,
    dateLabel: 'Saturday, December 5',
    testCenter: 'Carrollton',
    instructorName: 'Quamie',
  },
} satisfies TemplateEntry
