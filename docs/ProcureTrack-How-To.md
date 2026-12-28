# ProcureTrack How-To Guide

ProcureTrack manages purchasing from an employee's request through approval, sourcing, ordering, receipt, invoice review, and payment. Sign in to FirmTrack and open **ProcureTrack** in the sidebar. The module must be enabled for your organization.

## Pages at a Glance

| Page | What it is for |
| --- | --- |
| `/procuretrack` | Overview of requisitions and purchase orders |
| `/procuretrack/requisitions` | Request items and review assigned approvals |
| `/procuretrack/vendors` | Maintain the shared vendor registry |
| `/procuretrack/catalog` | Maintain routine, pre-approved items |
| `/procuretrack/rfqs` | Invite vendors, compare quotes, and select a quote |
| `/procuretrack/purchase-orders` | Issue and amend purchase orders |
| `/procuretrack/goods-receipts` | Record full or partial deliveries |
| `/procuretrack/invoices` | Capture invoices and review matching results |
| `/procuretrack/payments` | Pay eligible invoices |
| `/procuretrack/contracts` | Track vendor agreements and expiry dates |
| `/procuretrack/budgets` | Set up departments and period budgets |
| `/procuretrack/reports` | View purchasing and spend summaries |
| `/procuretrack/settings` | Configure approval rules and vendor portal accounts |

The URLs above are relative to your FirmTrack site. The sidebar labels are the easiest way to navigate.

## Roles and Approvals

- Staff can submit requisitions.
- Owner, admin, and manager roles can manage vendors and catalog items.
- Owner and admin roles configure approval rules and create vendor portal accounts.
- The approval rule defines the amount range, optional department, and ordered approver roles. Rules can use manager, accounts, admin, or owner as approvers.
- Approval steps must be completed in order. A requester cannot approve their own requisition, even if they have the approver role.
- Accounts, owner, or admin roles handle invoice review and payments.

If an action is unavailable, your role may not have permission. Ask your FirmTrack administrator to check your role and the organization's ProcureTrack access.

## First-Time Setup

### 1. Add vendors

1. Open **Vendors**.
2. Enter the vendor name. Email and category are optional.
3. Select **Add vendor**.
4. Review the vendor's status. The available statuses are pending approval, active, and blacklisted. Only active vendors are offered when creating an RFQ.

The vendor registry is shared with AssetTrack. Keep vendor records current there rather than creating duplicate entries.

### 2. Create departments and budgets

1. Open **Budgets**.
2. Under **New department**, enter a department name and select **Add department**.
3. Under **New budget**, choose the department, enter the period start and end dates, and enter the budget amount.
4. Select **Add budget**.

Budget usage is calculated from current records: open purchase orders count as committed, paid invoices count as actual, and remaining is the budget less those amounts. Include the department on requisitions and purchasing records when you want them reflected in departmental totals.

### 3. Set approval rules

1. Open **Settings**.
2. Enter a minimum amount and, if needed, a maximum. Leave the maximum blank for an unbounded upper limit.
3. Optionally select a department, or leave **All departments** selected.
4. Set the approver sequence in order. Use **+ step** to add another approver.
5. Select **Add rule**.

Plan amount ranges so each request maps to the intended rule. Department-specific rules take precedence over rules for all departments; narrower matching amount ranges take precedence within the same scope.

### 4. Add routine catalog items (optional)

1. Open **Catalog**.
2. Enter the item name and optional unit price and preferred vendor.
3. To track stock, select **Track inventory** and enter a reorder point.
4. Select **Add item**.

Catalog items are pre-approved for routine purchasing and do not require an RFQ. When a recorded goods receipt brings tracked stock below its reorder point, ProcureTrack creates a **draft** restock requisition. It is not automatically submitted or approved; review and submit it from **Requisitions**.

## Purchase-to-Payment Workflow

### 1. Submit a requisition

1. Open **Requisitions** and complete **New requisition**.
2. Enter the item description and quantity. Add the estimated unit cost, department, catalog item, and reason when applicable.
3. Select **Submit requisition**.
4. Track its status on the requisitions page. The applicable approval chain is generated from the configured rules.

Approvers open **Requisitions**, review the request and its pending step, then choose **Approve** or **Reject**. Each step becomes available only after the previous step is decided. The requester cannot decide their own request.

### 2. Source quotes with an RFQ (optional)

Use an RFQ when you need vendor quotes. For an approved requisition:

1. Open **RFQs** and select the approved requisition.
2. Enter an RFQ title, select the active vendors to invite, and choose **Create RFQ**.
3. Record quotes as they arrive by selecting the invited vendor and entering unit price and quantity. Invited vendors can also submit quotes through the Vendor Portal.
4. Compare the quotes. Enter a written selection reason beside the chosen quote and select **Select**.

A quote cannot be selected without a reason. The awarded RFQ can then be used to issue a purchase order.

### 3. Issue a purchase order

1. Open **Purchase Orders**.
2. To use an awarded RFQ, select it under **From an awarded RFQ** and choose **Issue PO**. The selected vendor and quote details are carried into the order.
3. For a direct order, use **Direct**, select a vendor, enter the line description, quantity, and unit price, then choose **Issue PO**. This path is suitable for routine catalog purchases; enter the order details in the form.
4. Use the generated PO number when coordinating with the vendor.

If an issued PO needs a change, record it as an amendment with a reason so the change is auditable. Do not treat an issued order as an informal edit.

### 4. Record delivery

1. Open **Goods Receipts** and select an issued or partially received PO.
2. Enter the quantity received for each line. Leave lines with no delivery at zero/blank.
3. Select **Record receipt**.

You can record partial deliveries over multiple receipts. The PO status updates to partially received or received as quantities arrive. For tracked catalog items, receiving goods also updates stock and checks the reorder point.

### 5. Capture and review an invoice

1. Open **Invoices** and select the relevant PO.
2. Enter the invoice number and date, then enter the invoiced quantity for each applicable PO line.
3. Select **Capture invoice**.
4. Review the match result for each line. ProcureTrack compares the PO, recorded receipts, and invoice quantities/prices.
5. If an invoice is mismatched, investigate the listed reasons. To approve a mismatch, enter a review note and select **Approve**; otherwise select **Reject**.

Only accounts, owner, or admin roles can capture or review invoices. A mismatch is not automatically approved.

### 6. Pay an eligible invoice

1. Open **Payments**.
2. Select a matched or approved invoice.
3. Enter the payment method and reference if available.
4. Select **Pay invoice** and confirm the payment appears in the payment list.

The payment is posted to AccountTrack's ledger. The current Payments form pays the remaining invoice balance; it does not offer a partial-amount field. Only accounts, owner, or admin roles can post payments.

## Other Features

### Vendor portal

1. An owner or admin opens **Settings** and completes **Invite a vendor to the portal**: select the vendor, enter the vendor contact email, set a temporary password, and select **Create portal account**.
2. Share the temporary password with the vendor through an appropriate secure channel. Vendors cannot self-register.
3. The vendor signs in at `/vendor-portal/login` and opens the dashboard.

The dashboard lets a vendor respond to their RFQ invitations, view their own purchase orders, and submit an invoice against one of those orders. Vendors only see their own portal records.

### Contracts

Open **Contracts**, enter a title, select a vendor, and optionally enter start and end dates. Select **Add contract**. The page shows an expiry badge. Owners, admins, and managers receive email reminders 30, 7, and 1 day before a contract expires.

### Reports

Open **Reports** for total purchase orders, average PO cycle time, estimated RFQ savings, late deliveries, and spend by vendor and department. These figures are summaries; use the relevant module page to inspect or act on individual records.

## Quick Troubleshooting

- **No vendors appear in an RFQ:** check that the vendor status is active.
- **No approved requisition appears in RFQs:** the requisition must complete its approval chain first.
- **An approval action is unavailable:** confirm the signed-in user's role matches the pending step and that they are not the requester.
- **An invoice cannot be paid:** it must be matched or approved, and it must have an unpaid balance.
- **A restock request is missing:** inventory tracking and a reorder point must be set on the catalog item; stock is checked when a goods receipt is recorded. The resulting requisition is a draft.
- **A department budget seems incomplete:** check that records are assigned to that department and fall within the budget period.