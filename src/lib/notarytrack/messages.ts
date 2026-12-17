// Who hears about what. Pure. Emails name the reference and service but never
// carry documents, ID details or the reasons staff typed: those need sign-in.
export type NotifyEvent =
  | 'submitted' | 'notary_assigned' | 'approved' | 'correction_required' | 'rejected' | 'cancelled'
  | 'payment_recorded' | 'payment_reversed' | 'fee_waived' | 'appointment_requested' | 'appointment_booked'
  | 'appointment_cancelled' | 'appointment_missed' | 'appointment_reminder' | 'act_recorded' | 'completed'
  | 'certificate_withdrawn' | 'complaint_lodged'

export type Audience = 'client' | 'notary' | 'managers'

export type MessageFacts = { reference: string; service: string; balance: string | null; appointment: string | null }

export function messagesFor(event: NotifyEvent, f: MessageFacts): { to: Audience; subject: string; text: string }[] {
  const about = `${f.service} (${f.reference})`
  const when = f.appointment || 'the agreed time'
  const owed = f.balance ? ` The amount to pay is ${f.balance}.` : ''
  const to = (audience: Audience, subject: string, text: string) => ({ to: audience, subject: `${subject}: ${f.reference}`, text })

  switch (event) {
    case 'submitted': return [
      to('managers', 'New notarisation request', `${about} has been submitted and is waiting for review.`),
      to('notary', 'Application submitted', `${about}, assigned to you, has been submitted.`),
    ]
    case 'notary_assigned': return [to('notary', 'Application assigned to you', `You have been assigned ${about}.`)]
    case 'approved': return [to('client', 'Application approved', `Your application for ${about} has been approved.${owed}`)]
    case 'correction_required': return [to('client', 'Correction needed', `Your application for ${about} needs a correction. Sign in to see what to change and submit it again.`)]
    case 'rejected': return [to('client', 'Application not accepted', `Your application for ${about} was not accepted. Sign in to see why.`)]
    case 'cancelled': return [to('client', 'Application cancelled', `Your application for ${about} has been cancelled.`)]
    case 'payment_recorded': return [to('client', 'Payment received', `We have recorded your payment for ${about}. Your receipt is in the portal.${f.balance ? ` Still to pay: ${f.balance}.` : ''}`)]
    case 'payment_reversed': return [to('client', 'Payment reversed', `A payment for ${about} has been reversed.${owed} Contact the firm if you did not expect this.`)]
    case 'fee_waived': return [to('client', 'Nothing to pay', `There is nothing left to pay for ${about}.`)]
    case 'appointment_requested': return [to('managers', 'Appointment requested', `The client for ${about} has asked for a time. Book it from the application.`)]
    case 'appointment_booked': return [
      to('client', 'Appointment confirmed', `Your appointment for ${about} is on ${when}. Bring the original document and your ID.`),
      to('notary', 'Appointment booked', `${about} is booked with you on ${when}.`),
    ]
    case 'appointment_cancelled': return [
      to('client', 'Appointment cancelled', `Your appointment for ${about} has been cancelled. The firm will agree a new time.`),
      to('notary', 'Appointment cancelled', `The appointment for ${about} has been cancelled.`),
    ]
    case 'appointment_missed': return [to('client', 'Missed appointment', `You were recorded as not attending your appointment for ${about}. Sign in to ask for another time.`)]
    case 'appointment_reminder': return [
      to('client', 'Appointment tomorrow', `A reminder: your appointment for ${about} is on ${when}. Bring the original document and your ID.`),
      to('notary', 'Appointment tomorrow', `A reminder: ${about} is booked with you on ${when}.`),
    ]
    case 'act_recorded': return [
      to('notary', 'ENR registration pending', `The act for ${about} is recorded. Register it and enter the ENR reference.`),
      to('managers', 'ENR registration pending', `${about} is waiting for its ENR reference.`),
    ]
    case 'completed': return [
      to('client', 'Your notarised document is ready', `${about} is complete. Sign in to download your copy and certificate link.`),
      to('notary', 'Application completed', `${about} is complete and its certificate has been issued.`),
    ]
    case 'certificate_withdrawn': return [to('client', 'Certificate withdrawn', `The certificate for ${about} has been withdrawn. Do not rely on it. Contact the firm.`)]
    case 'complaint_lodged': return [to('managers', 'Complaint lodged', `The client for ${about} has lodged a complaint. Open Cases in NotaryTrack to review it.`)]
  }
}
