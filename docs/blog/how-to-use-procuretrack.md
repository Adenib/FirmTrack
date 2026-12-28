---
title: "How to Use ProcureTrack: From Purchase Request to Payment in One Place"
slug: how-to-use-procuretrack
excerpt: "A friendly walkthrough of ProcureTrack, FirmTrack's purchase-to-pay module: requisitions, approvals, RFQs, purchase orders, deliveries, invoices and payments."
---

Every firm buys things: toner, law reports, laptops, a new generator service contract. In too many offices, that process lives in WhatsApp chats, paper memos and somebody's memory. ProcureTrack brings it all into FirmTrack, so a request moves from "we need this" to "the vendor has been paid" with a clear approval trail at every step.

This guide walks you through setting up ProcureTrack and running your first purchase from start to finish. To begin, sign in to FirmTrack and open **ProcureTrack** in the sidebar. (If you can't see it, ask your administrator to confirm the module is enabled for your firm.)

## Who Can Do What

ProcureTrack follows your FirmTrack roles, so people only see the actions that fit their job:

- **Any staff member** can submit a requisition.
- **Owners, admins and managers** can manage vendors and catalog items.
- **Owners and admins** set up approval rules and create vendor portal accounts.
- **Accounts, owners and admins** capture and review invoices and post payments.

Approvers can be managers, accounts, admins or owners, depending on how your rules are set up. And for good governance, nobody can approve their own requisition, even if they hold the approver role.

## Getting Set Up

A little setup up front makes everything else run smoothly.

### Add your vendors

1. Open **Vendors**.
2. Enter the **Vendor name**. **Email** and **Category** are optional.
3. Click **Add vendor**.
4. Check the vendor's status: pending approval, active or blacklisted.

Only active vendors can be invited to quote, so make sure your trusted suppliers are marked active. The vendor list is shared with AssetTrack, so if a vendor already exists there, use that record instead of creating a duplicate.

### Create departments and budgets

1. Open **Budgets**.
2. Under **New department**, type a department name and click **Add department**.
3. Under **New budget**, pick the department, set the period start and end dates, and enter the **Budget amount**.
4. Click **Add budget**.

ProcureTrack keeps the figures current for you. Open purchase orders count as committed spend, paid invoices count as actual spend, and the remaining figure is your budget minus both. Tag requisitions with a department so they show up in the right totals.

### Set your approval rules

1. Open **Settings**.
2. Under **New approval rule**, enter a **Min amount** and, if you need one, a **Max amount**. Leave the max blank for "no upper limit".
3. Choose a department, or leave **All departments** selected.
4. Build the **Approver sequence (in order)**. Use **+ step** to add another approver and **- step** to remove one.
5. Click **Add rule**.

For example, you might have requests under ₦100,000 approved by a manager alone, while anything above goes to a manager, then accounts, then an owner. When several rules could apply, a department-specific rule wins over an "All departments" rule, and a narrower amount range wins within the same scope.

### Add routine items to the catalog (optional)

1. Open **Catalog**.
2. Enter the **Item name**, and optionally a **Unit price** and preferred vendor.
3. To track stock, tick **Track inventory** and enter a **Reorder point**.
4. Click **Add item**.

Catalog items are pre-approved routine purchases, so they don't need an RFQ. If you track inventory, ProcureTrack keeps an eye on stock levels for you. When a delivery is recorded and stock falls below the reorder point, a **draft** restock requisition appears in **Requisitions**, marked "auto-generated (low stock)". It is a prompt for someone to act on; it is never submitted or approved automatically.

## Running a Purchase from Start to Finish

### Step 1: Submit a requisition

1. Open **Requisitions** and fill in the **New requisition** form.
2. Enter the **Item description** and **Quantity**. Add an **Estimated unit cost**, a department, a catalog item and a **Reason** where they apply.
3. Click **Submit requisition**.

ProcureTrack works out the approval chain from your rules straight away. You can follow the status on the same page, and you can **Cancel** a request while it is pending approval or approved.

### Step 2: Get it approved

When it's your turn to approve, the request shows **Approve** and **Reject** buttons on the **Requisitions** page. Approvals happen strictly in order, so step two only opens once step one has been decided.

### Step 3: Collect quotes with an RFQ (optional)

When you want competing quotes for an approved requisition:

1. Open **RFQs** and choose the approved requisition.
2. Enter an **RFQ title**, tick the active vendors you want to invite, and click **Create RFQ**.
3. As quotes come in, choose the vendor, enter the **Unit price** and **Qty**, and click **Record quote**. Vendors on the portal can also submit their quotes themselves.
4. Compare the quotes side by side. Beside the winning quote, type a **Reason** and click **Select**.

A reason is required before you can select a quote. That reason becomes part of your audit trail, which is very useful when a partner or auditor later asks, "Why did we go with this vendor?"

### Step 4: Issue a purchase order

1. Open **Purchase Orders**.
2. If you ran an RFQ, use **From an awarded RFQ**, select it and click **Issue PO**. The vendor and quote details are carried over for you.
3. For routine purchases, use **Direct (e.g. a catalog item)**: choose the **Vendor**, enter the **Line description**, **Qty** and **Unit price**, then click **Issue PO**.
4. Use the generated PO number whenever you deal with the vendor.

If an issued order is no longer needed, click **Cancel** on it.

### Step 5: Record the delivery

1. Open **Goods Receipts** and choose an open purchase order.
2. Enter the **Qty received** for each line. Leave lines that haven't arrived blank.
3. Click **Record receipt**.

Partial deliveries are fine. Record each one as it arrives, and the PO status moves to partially received, then received. For catalog items with inventory tracking, stock is updated at the same time.

### Step 6: Capture and check the invoice

1. Open **Invoices** and choose the purchase order.
2. Enter the **Invoice number** and date, then the **Qty invoiced** for each line.
3. Click **Capture invoice**.

ProcureTrack then does the matching for you, comparing what was ordered, what was received and what was invoiced. If everything lines up, the invoice is matched. If not, you'll see the reasons. Look into them, and if the difference is acceptable, enter a **Review note** and click **Approve**. Otherwise, click **Reject**. Mismatches are never approved automatically.

### Step 7: Pay the vendor

1. Open **Payments**.
2. Choose a matched or approved invoice.
3. Enter the **Payment method** and a **Reference** if you have one.
4. Click **Pay invoice**.

The payment covers the invoice's remaining balance and is posted to AccountTrack's ledger automatically, so your books stay in step with your purchasing.

## The Vendor Portal

The vendor portal lets your suppliers do some of the work themselves.

1. An owner or admin opens **Settings** and goes to **Invite a vendor to the portal**.
2. Choose the vendor, enter the **Vendor contact email**, set a **Temporary password**, and click **Create portal account**.
3. Share the temporary password with the vendor through a secure channel. Vendors can't sign themselves up.

Once signed in to the Vendor Portal, a vendor can see their **RFQ invitations** and **Submit quote** (with unit price, quantity and lead time), view **Your purchase orders**, and **Submit an invoice** against one of their orders. Each vendor only ever sees their own records.

## Contracts and Reports

**Contracts:** Open **Contracts**, enter a **Title**, choose the **Vendor**, add start and end dates if you have them, and click **Add contract**. Each contract shows whether it is active or expired, and owners, admins and managers get email reminders 30, 7 and 1 day before a contract expires. No more surprise lapses on the cleaning or security contract.

**Reports:** Open **Reports** for **Total POs**, **Avg PO cycle time**, **Estimated RFQ savings**, **Late deliveries**, plus **Spend by vendor** and **Spend by department**. These are summaries, so use the relevant page when you need to act on a specific record.

## Tips

- **Can't see a vendor when creating an RFQ?** Check that its status is active.
- **Requisition missing from RFQs?** It has to complete its full approval chain first.
- **Approve button missing?** Make sure your role matches the pending step, and remember you can't approve your own request.
- **Invoice won't pay?** It must be matched or approved and still have an unpaid balance.
- **Budget figures look low?** Confirm the records are tagged with the department and fall within the budget period.
- **Plan your approval ranges carefully** so every amount falls under the rule you intended.

Ready to take purchasing out of WhatsApp and into a proper trail? Open **ProcureTrack** in your sidebar and add your first vendor today.
