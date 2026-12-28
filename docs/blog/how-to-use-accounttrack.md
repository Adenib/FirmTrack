---
title: "How to Use AccountTrack: Practical Law Firm Accounting in FirmTrack"
slug: how-to-use-accounttrack
excerpt: "Learn to bill matters, receive payments, manage trust money, reconcile your bank, handle foreign currency and run financial statements in AccountTrack."
---

AccountTrack is the accounting engine behind FirmTrack. It's built around how law firms actually work: matters, disbursements, client trust money, retainers and invoices. Underneath, it is a proper double-entry general ledger, so every action you take posts a balanced journal entry automatically. You don't need to be an accountant to use the day-to-day features, but your accountant will be glad the books are kept properly. This guide covers the main tasks, from your first setup to month-end.

## Who can use AccountTrack

- Owners, admins and Accounts staff can record transactions: disbursements, trust and retainer entries, invoices, payments, checks, journal entries and bank reconciliations.
- Only owners and admins can manage currency settings, run FX revaluation, close or reopen accounting periods, and change an account's cash/bank flag or currency on the Chart of Accounts.

Open **AccountTrack** in the sidebar. You'll see **Overview**, **Accounting Periods**, **Registers**, **Reconciliation**, **Chart of Accounts**, **Statements** and **Lawyer Overview**. The Overview page also has quick links across the top to **New G/L Adjustment**, **Write Check**, **Receive Payment**, **Profitability** and **Currencies**.

## First-time setup

### 1. Review your Chart of Accounts

1. Open **Chart of Accounts**.
2. You'll see a set of accounts marked **Default**, such as Operating Cash, Trust Bank Account, Accounts Receivable, Fees Earned and Retained Earnings. These power the automatic postings and can't be deleted.
3. To add your own (rent, bank charges, a second bank account and so on), enter an optional **Code**, a **Name**, choose the **Type** (asset, liability, equity, revenue or expense) and, if needed, a **Currency**.
4. For a bank or cash account, choose type **asset** and tick **Cash/bank account**. Only flagged accounts appear when writing checks, receiving payments and reconciling.
5. Click **Add account**.

### 2. Set up currencies (owners and admins)

If you bill any clients in foreign currency, open **Currencies** from the Overview page.

1. **Base currency:** your reporting currency, normally NGN. It can be changed until your first transaction is posted, then it's locked.
2. **Enabled foreign currencies:** type a three-letter code such as USD or GBP and click **Enable currency**.
3. **Exchange rates:** choose **From** and **To** currencies, enter the **Rate** and **Effective date**, and click **Add rate**. FirmTrack doesn't fetch rates for you; enter them yourself and keep them current.

Once a currency is enabled, you can pick it as the **Billing Currency** on a client or matter under **Admin**, and as the currency of an asset or liability account (for example, a real domiciliary USD account).

## Day-to-day work on a matter

On the **Overview** page, start typing in **Select a matter...** and choose the matter. You'll see a summary card and several panels.

### Recording a disbursement

1. In **Add disbursement**, enter the **Date**, a **Description** (for example "Filing fees, Federal High Court") and the **Amount**.
2. Click **Add**.

The disbursement now waits as an unbilled item for this matter.

### Trust and retainer money

1. In **Trust / Retainer ledger**, choose **Trust** or **Retainer** as the **Type**.
2. Enter the **Amount**: a positive number for money coming in, a negative number for money going out.
3. Add a **Description** and click **Add entry**.

The ledger list below shows each entry, with money out highlighted in red.

### Creating an invoice

1. In **Create invoice from unbilled items**, tick the time entries (from TimeTrack) and disbursements you want to bill.
2. Click **Create invoice**.

The invoice appears under **Invoices** with its number, total, amount paid and status. If the matter bills in a foreign currency, the invoice is raised in that currency and converted to your base currency using your saved exchange rate; if no rate exists for that pair, you'll be asked to add one first. If BillTrack is active, it will email the invoice and handle reminders.

### Recording a simple payment

Next to any open invoice, type the amount into **Payment** and click **Record payment**.

### Setting a matter budget

In the **Budget** panel, click **Set budget**, enter a **Budget ceiling** and optional **Notes**, then click **Save**. A progress bar compares actual spend (invoiced plus unbilled work) against the ceiling and flags **Over budget** in red.

## Receiving a payment across several invoices

When one client transfer covers several things, use **Receive Payment**.

1. Choose the **Deposit to account** (your operating bank, for example), enter **From**, **Date**, **Amount received**, an **Explanation**, the **Payment method** (Cash, Check, Wire or Transfer) and an optional **Reference**.
2. Under **Apply to invoices**, search for the matter. Its open invoices load with their **Balance O/S**. Type how much goes to each in **Allocate**.
3. If part of the money belongs elsewhere, use **+ Add Trust Transfer**, **+ Add to Retainer** or **+ Add Refund**, pick the matter and enter the amount. A refund here holds the money in trust; pay it out later as a check from Trust.
4. Watch **Amount Unallocated**. It must reach zero before **Record payment** becomes available.
5. Click **Record payment**. A results table shows each allocation as **Posted**, **Failed** or **Not attempted**.

For foreign-currency invoices, any difference between the rate at invoicing and the rate at payment is booked automatically as a foreign exchange gain or loss.

## Writing a check

Use **Write Check** to pay money out.

1. Choose the **Account** to pay from, enter the **Payee**, an optional **Check #**, the **Date** and an **Explanation**.
2. Add a line for each part of the payment: an optional **Matter**, **Explanation**, **Amount** and the **G/L Account** it should be charged to. Click **+ Add line** for more.
3. Tick **Hold** on any line you want to leave out of this check for now.
4. Click **Post check**.

If you pay from the **Trust Bank Account**, every line needs a matter and reduces that matter's trust balance; there's no G/L account choice. If any trust line fails, use **Retry remaining lines**.

## Manual journal entries

For accruals, corrections or anything else, use **New G/L Adjustment**.

1. Check the **Date** and suggested **Reference**, and enter an **Explanation**.
2. For each line, choose the **G/L Account**, add a description, and enter a **Debit** or a **Credit**.
3. When **Balance** shows 0.00 in green, click **Post journal entry**.

Checks, receipts and journal entries all have a **Save as recurring template** option. Tick it and name the template, and next time pick it from **Use a recurring template** to pre-fill the form. Amounts are left blank each time.

## Bank reconciliation

1. Open **Reconciliation** and choose the bank **Account**.
2. Click **New import**, enter **Statement start**, **Statement end**, **Opening balance** and **Closing balance**.
3. Optionally upload a CSV with columns date, description, amount and reference (positive for deposits, negative for withdrawals). You can also add lines later with **Add line manually**.
4. Click **Create import**, then **Reconcile** on that statement.
5. For each line, AccountTrack suggests ledger entries with the exact same amount within five days. Click **Confirm match** on the right one.
6. For items not in your books yet, such as a bank charge, click **Mark as ignored**. You can **Unmatch** or **Unignore** later.

The **Still unaccounted for** tile turns green with a tick when every line is matched or ignored.

## Revaluing foreign-currency accounts (owners and admins)

If you hold foreign-currency bank accounts, go to **Currencies**, pick an **As of date** under **Revalue foreign-currency accounts** and click **Revalue now**. Each account is restated at that date's rate and the difference is booked as unrealised FX gain or loss. This also runs automatically when you close an accounting period.

## Reports and month-end

- **Statements:** choose **Month to Date**, **End of Last Month**, **Year to Date** or **End of Last Year**, or set **From** and **To / As of**, then click **Run**. You get an Income Statement and a Balance Sheet, with a **Balanced** check. **View in** shows figures translated into another enabled currency for reference only.
- **Registers:** read-only tabs for **Time**, **General**, **Trust**, **Expense**, **Invoice**, **Ledger** and **Matter**.
- **Lawyer Overview:** billable and non-billable hours, revenue, WIP and utilisation per lawyer, with optional targets via **Set budget**.
- **Profitability:** **By Client**, **By Matter** or **By Partner / Team**, showing revenue, cost, profit, margin, collection rate and WIP, with **Export to Excel**.
- **Accounting Periods (owners and admins):** choose **Month** or **Year**, set **Start** and **End**, and click **Close month** or **Close year**. Closing a month locks it against new postings; closing a year also moves profit into Retained Earnings. Use **Reopen** if you need to make corrections.

## Tips

- Flag every real bank account as **Cash/bank account** before you start, or it won't appear in checks or reconciliation.
- Enter exchange rates before billing in foreign currency, and update them regularly.
- Reconcile monthly, then close the month so nobody can post into it by accident.
- Use recurring templates for rent, salaries and other regular payments.

Open **AccountTrack** in your FirmTrack sidebar and get your firm's books in order today.
