# NotaryTrack: MVP build plan

Source spec: `NotaryTrack.docx` (project root). This plan covers the first release only.

## 1. Scope

**In:** notary profiles and verification status, service catalogue and pricing, client self-registration and portal, applications with document and ID upload, manual identity check, physical appointments, firm-recorded payments, manual Supreme Court register (ENR) reference, certificate reference, public QR verification, audit trail, basic reports.

**Out:** video sessions, automated identity or liveness checks, digital signing and seals, ENR integration, public Notary directory, online payments from clients, SMS, custom firm branding.

**Payments:** clients pay the law firm directly. The firm records each payment it receives. FirmTrack never holds the money.

## 2. Roles

No new staff role is added.

| Who | How it is determined | Can do |
|---|---|---|
| Firm owner / admin | Existing roles | Configure services, manage Notary profiles, manage applications, record payments |
| Notary | A staff user with an **active** notary profile | Review, accept or reject, and record the notarial act on applications assigned to them |
| Other staff | Existing roles | Intake, scheduling, chasing corrections |
| Client | Separate portal account, not in `users` | See and act on their own applications only |
| Public | No account | Check a verification reference |

Only the assigned Notary can record a notarial act. Owners, admins and partners have oversight but cannot do it for them. Recording an act requires an MFA-verified session.

FirmTrack does not confer Notary status. The firm records the Supreme Court registration number and evidence, and records who checked it and when.

## 3. Application lifecycle

```
draft -> submitted -> under_review -> approved -> paid -> scheduled
      -> awaiting_notary_action -> awaiting_enr -> completed
```

Side states: `correction_required` (returns to `submitted`), `rejected`, `cancelled`.

Rules, enforced in one server-side function:

- `approved` needs a passed identity check and an assigned Notary.
- `paid` needs recorded payments that cover the fee, or a waiver with a reason by an owner or admin.
- `awaiting_enr` needs a final document uploaded and the act recorded by the assigned Notary.
- `completed` needs an ENR reference, or a recorded reason why registration does not apply.
- Every change is written to the audit log with who, when and why.

Exceptions (no-show, reschedule, payment reversal, suspected fraud, complaint) are recorded as audit events with a reason. They do not get their own screens in this release.

## 4. Database tables

All are prefixed `notarytrack_`, carry `tenant_id`, and have row level security, following the ProcureTrack migration.

| Table | Holds |
|---|---|
| `notary_profiles` | Staff user, registration number, appointment evidence, state, status (pending, verified, active, suspended, revoked, expired), expiry date |
| `services` | Name, category, fee, required documents, witnesses needed, active |
| `clients` | Portal identity (`auth_user_id`), individual or company, contact details |
| `applications` | Reference, client, service, assigned Notary, status, fee at time of application, original delivery type (signed original or scan) |
| `documents` | Application, kind (original, ID, final), version, storage path, SHA-256. Never overwritten |
| `identity_checks` | ID type, masked ID number, outcome, checked by, date |
| `signatories` | Signatories and witnesses |
| `appointments` | Notary, office, requested and confirmed time, status |
| `payments` | Amount, method, bank reference, date received, recorded by. Reversed by a new row, never edited |
| `notarial_acts` | Act type, Notary, performed at, ENR reference, ENR confirmed at |
| `certificates` | Certificate number, public verification token, final document hash, status (valid, withdrawn) |
| `audit_log` | Append-only, with update and delete revoked |

Files go in a private storage bucket and are served through short-lived signed links.

## 5. Screens

**Staff (`/notarytrack`)**: dashboard, applications list and detail, appointments, payments, Notaries, services, reports, settings.

**Client portal (`/notary-portal`)**: register through a firm-specific link, log in, new application, my applications, upload, request appointment, view payment instructions and receipts, download final copy.

**Public (`/verify/[token]`)**: reference, Notary name and registration number, firm, document category, date, ENR reference, status. The visitor can select a file to check that its hash matches; the file is not uploaded. The document itself is never shown, and the page says this is a FirmTrack record, not a Supreme Court verification.

## 6. Order of work

1. **Foundation:** migration, storage bucket, module registration (sidebar, pricing, Creator Console lists, `subscriptions.module` check constraint, organisation deletion).
2. **Firm setup:** Notary profiles and service catalogue.
3. **Applications:** staff-created applications, documents, hashing, identity check, lifecycle engine, audit log.
4. **Client portal:** registration with email confirmation, rate limiting, uploads, tracking.
5. **Appointments and payments:** scheduling, payment recording, receipts.
6. **Completion:** notarial act, ENR reference, certificate, QR code, verification page.
7. **Dashboard, reports and email notifications.**
8. **Tests:** one firm cannot read another's records, one client cannot read another's, lifecycle rules, and the public page leaks nothing.

Technical notes:

- `src/proxy.ts` must let `/notary-portal` and `/verify` through without a staff login.
- QR codes need a new dependency (`qrcode`).
- Read the relevant Next.js guides in `node_modules/next/dist/docs/` before writing code.

## 7. Assumed unless changed

| Question | Assumption |
|---|---|
| Module price | Same per-tier model as other add-ons (NGN 2,000 / 2,500 / 4,000), editable in Creator Console. The spec's ₦15,000 to ₦60,000 plans are not used |
| How clients join | Self-registration through the firm's own link |
| AccountTrack | Recorded payments are not posted to the ledger |
| Backup and restore | NotaryTrack is not added to tenant export in this release |

## 8. Before launch (not code)

- A lawyer should confirm what the Supreme Court rules require for notarial acts, records and the wording on certificates and the verification page. The spec's legal statements have not been checked.
- A privacy notice and a retention period for ID documents are needed under the Nigeria Data Protection Act.
