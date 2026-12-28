---
title: "How to Use BillTrack: Send Invoices, Chase Payments and Track What's Owed"
slug: how-to-use-billtrack
excerpt: "A practical walkthrough of BillTrack: emailing invoices to clients, automatic reminders, recording payments and reading your billing reports."
---

Chasing fees is nobody's favourite part of running a law firm. BillTrack takes most of that work off your plate. It gathers every invoice in the firm on one screen, emails each one to the client with a PDF attached, sends polite reminders on a schedule you choose, and keeps a running picture of what has been billed, what is still sitting as unbilled work, and what has actually been paid. This guide walks through each part, step by step.

## Before you start

BillTrack works hand in hand with two other FirmTrack modules, so it helps to know where things come from:

- **Time and disbursements** are recorded in TimeTrack and AccountTrack. These are the raw material for invoices.
- **Invoices** are created in AccountTrack (or automatically, as explained below). BillTrack shows those same invoices firmwide and handles sending, reminders and payment follow-up.
- **The client's email address** comes from the client record under **Admin > Clients**. If a client has no email on file, BillTrack will tell you on the invoice card ("No client email on file"), and there is nowhere to send it until you add one.

The BillTrack module must be active for your organisation. Open **BillTrack** in the sidebar to get started. You'll see three pages under it: **Overview**, **Reports** and **Settings**.

## Who can do what

- Anyone with access to BillTrack can view the invoice list.
- **Send now**, **Send reminder now**, **Pause reminders** and **Resume reminders** are available to owners, admins and Accounts staff for every invoice, and to the matter's responsible lawyer for their own matters.
- **Record payment** is limited to owner, admin and Accounts roles.
- **Settings** can only be opened by owners and admins.

If a button gives you a "Not authorized" message, ask your FirmTrack administrator to check your role.

## How invoices get into BillTrack

There are two ways an invoice appears on the BillTrack **Overview** page.

**1. Created by hand in AccountTrack**

1. Open **AccountTrack** in the sidebar and search for the matter in the **Select a matter...** box.
2. In the **Create invoice from unbilled items** panel, tick the time entries and disbursements you want to bill.
3. Click **Create invoice**.

The invoice is numbered and posted to the firm's books automatically, and it immediately shows up in BillTrack.

**2. Generated automatically on the matter's billing cycle**

BillTrack runs a daily job in the background. For each active matter, on its billing day, it gathers any unbilled billable time and unbilled disbursements and creates an invoice for them. Matters bill monthly by default; matters set to a custom cycle are never auto-invoiced and must be billed by hand. If a matter has nothing unbilled on its billing day, no invoice is created.

**Multi-currency note:** an invoice is raised in the matter's **Billing Currency** (set on the matter under **Admin > Matters**, or inherited from the client's billing currency). If that isn't your firm's base currency, an exchange rate for that currency pair must exist under **AccountTrack > Currencies**, otherwise the invoice can't be created. Foreign-currency invoices display with the currency code (for example "USD 1,500.00"); naira invoices show with the ₦ sign.

## Using the Overview page

Open **BillTrack > Overview**. Each invoice appears as a card showing:

- The invoice number and matter name
- The client's name and email address
- **Total**, **Paid**, **Status**, **Due** and **Last sent** (with the date and whether it was the initial notice or a reminder, or "Never")
- A yellow **Reminders paused** badge if reminders have been switched off for that invoice

Use the **Status** dropdown at the top to filter the list to **open**, **partially paid**, **paid** or **void** invoices, or leave it on **All**.

### Sending an invoice right away

You don't have to wait for the daily job. To email a client immediately:

1. Find the invoice card.
2. Click **Send now**. If the invoice has been sent before, the button reads **Send reminder now** instead.

The client receives an email with the invoice PDF attached. The first email reads as an invoice notice; later emails are worded as a friendly reminder that the invoice remains unpaid. The **Last sent** field updates once it goes out. Sending is disabled for void invoices.

### Automatic sending and reminders

Every day, BillTrack also checks all open and partially paid invoices:

- Any invoice that has **never been sent** gets its first email automatically.
- Any invoice whose last email was sent at least as many days ago as your **Reminder cadence** gets a reminder.
- Paid, void and paused invoices are skipped.

So, in practice, once an invoice exists, the client will hear about it without anyone lifting a finger, and will keep getting reminders until it's paid or you pause it.

### Pausing and resuming reminders

Sometimes you need the reminders to stop, for example while you're negotiating with a client or a payment plan has been agreed.

1. On the invoice card, click **Pause reminders**.
2. The yellow **Reminders paused** badge appears.
3. When you're ready, click **Resume reminders**.

Pausing only stops the automatic emails. You can still click **Send now** or **Send reminder now** manually at any time.

### Recording a payment

When a client pays (by transfer, cheque, cash or otherwise):

1. Find the invoice card.
2. Type the amount received into the **Payment** box.
3. Click **Record payment**.

The **Paid** figure and **Status** update straight away. A part-payment moves the invoice to **partially paid**; once the full amount is in, it becomes **paid** and drops out of the reminder schedule. The payment is also posted to the firm's books in AccountTrack. The payment box doesn't appear on paid or void invoices.

If one client payment needs to be split across several invoices, or part of it is going into trust or a retainer, use **AccountTrack > Receive Payment** instead, which lets you allocate a single receipt across multiple invoices.

## Setting up BillTrack (owners and admins)

Open **BillTrack > Settings**.

1. **Reminder cadence (days):** how often an unpaid, non-paused invoice gets re-sent. The default is 7 days. Enter any whole number of 1 or more.
2. **Custom email sender (optional):** by default, invoice emails go out from FirmTrack's shared sender. If you'd like them to come from your own address, fill in:
   - **From email**, for example billing@yourfirm.com
   - **From name**, for example "Your Firm Billing"
   - **Resend API key**, from your own Resend email account. For security, the saved key is never shown again; you'll only see its last four characters. Leave the box blank to keep the current key.
3. Click **Save settings**. You'll see "Settings saved." when it's done.

Leave the sender fields blank if you're happy using the shared default.

## Reading your billing reports

Open **BillTrack > Reports** for a firmwide view of billing activity.

1. Choose a quick range: **Month to Date**, **Last Month**, **Year to Date** or **Last Year**. Or pick your own **From** and **To** dates and click **Run**.
2. Review the four summary tiles:
   - **Bills Sent**: the value and number of invoices raised in the period
   - **Pending (WIP)**: unbilled time and disbursements, the work that hasn't been invoiced yet
   - **Paid**: payments recorded in the period
   - **Total Billed**: the total invoiced in the period
3. Below the tiles, a bar chart breaks **Sent**, **Pending** and **Paid** down over the period so you can spot trends.

A large Pending (WIP) figure is a useful nudge that there's work sitting unbilled.

## Tips

- **Check client emails first.** Scan the Overview for "No client email on file" and fix those records under **Admin > Clients** before your billing day.
- **Pick a sensible cadence.** Seven days works for most firms. Too short can feel aggressive to clients; too long lets debts drift.
- **Pause, don't ignore.** If a client has agreed a payment plan, pause reminders on that invoice so they don't receive emails that contradict your conversation.
- **Record payments promptly.** Reminders stop as soon as an invoice is marked paid, so the faster payments are logged, the fewer awkward "you still owe us" emails go out by mistake.
- **Use custom matters wisely.** Any matter on a custom billing cycle won't be auto-invoiced, so make sure someone owns billing for those.

Open **BillTrack** in your FirmTrack sidebar today and let it do the chasing for you.
