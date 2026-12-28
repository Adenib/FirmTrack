---
title: "How to Use AssetTrack: Laptop Repair Tickets and Your IT Asset Register"
slug: how-to-use-assettrack
excerpt: "Report a faulty laptop in a minute, track the repair to collection, and keep a clean asset register with repair-or-replace guidance. A guide to AssetTrack."
---

When a lawyer's laptop stops working the day before a filing deadline, nobody wants the problem lost in a chat group or a hallway conversation. AssetTrack gives your firm a simple way to report laptop problems, track each repair from fault report to collection, and keep a proper register of the laptops you own. It also helps your IT team decide when a repair is worth it and when it is time to replace the machine.

This guide covers reporting a problem, handling tickets as IT staff, managing the asset register, settings, and reports.

## Finding AssetTrack

1. Sign in to FirmTrack.
2. In the sidebar, expand **AssetTrack**.
3. You will see **Tickets**, **Asset Register**, **Reports** and **Settings**.

Clicking **AssetTrack** itself opens an overview with three quick counts: **Open tickets**, **Laptops in repair** and **Active laptops**.

### Who can do what

- **Everyone** can report a laptop problem, follow their own tickets, and view the asset register.
- **Owners, admins and managers** act as IT staff. They see all tickets, update and decide on repairs, add and edit laptops, and view the reports.
- **Owners and admins** manage **Settings**, including email notifications and the SharePoint sync.

## Reporting a laptop problem (all staff)

1. Go to **AssetTrack** > **Tickets**.
2. Under **Report a laptop problem**, use the search box to find your laptop by your name or by the laptop's tag or model.
3. Select it from **Which laptop? (optional)**. You can leave this blank if your laptop is not in the register.
4. Choose a category: **Software**, **Hardware**, **Charger / Power**, **Slow performance**, **Physical damage** or **Other**.
5. Choose the impact:
   - **Low — minor inconvenience**
   - **Normal — work affected**
   - **High — significant disruption**
   - **Critical — unable to work**
6. Describe the problem: the symptoms, when they started, and any error messages. Give at least a short sentence.
7. Enter the **Email for updates on this ticket**.
8. Click **Submit ticket**.

FirmTrack shows your reference number, for example **AT-3F9A1C02**. Keep it handy when you speak to IT. If your firm has set up notifications, the IT team gets an email about your ticket straight away.

### Following your ticket

Your tickets appear under **My tickets**, with the current status, the diagnosis and the resolution notes as IT adds them.

- Changed your mind or fixed it yourself? Click **Cancel ticket** any time before the laptop is returned.
- When IT marks the ticket as **Returned**, you receive an email saying your laptop is ready for collection. Once you have the laptop back, click **Confirm laptop received**. This confirms and closes the ticket in one step.

## Handling tickets (owner, admin or manager)

IT staff see **All tickets**, including who reported each one. Every ticket has an update panel underneath.

### Update a ticket

1. Choose the new status from the status dropdown. The stages are: Submitted, Triage, Remote Support, Awaiting Device, Diagnosis, Awaiting Approval, Awaiting Parts, Vendor Repair, Testing, Ready For Collection, Returned, Closed, Replacement Recommended and Cancelled.
2. Fill in whatever applies: **Vendor (if external)**, **Est. repair cost**, **Est. replacement cost**, **Parts status** and **Diagnosis**.
3. Click **Save update**.

When a ticket linked to a laptop moves to **Triage**, the laptop is marked **in repair** in the register. When the ticket is **Returned**, **Closed** or **Cancelled**, the laptop goes back to **active**.

### Repair or replace?

Use the decision dropdown to record **Repair**, **Replace** or **Warranty** (it starts as **Pending**). When you save cost estimates or a decision, AssetTrack compares the repair cost with the replacement cost and shows a recommendation:

- **Within policy to repair**, when repair costs up to 40% of the replacement cost.
- **Manager review suggested (40–60% of replacement cost)**.
- **Replacement suggested (over 60% of replacement cost)**.

You need both estimates for a recommendation. Cost estimates and vendor names are visible to IT staff only, not to the employee who reported the problem.

### Return and close

1. When the laptop is fixed, enter the **Resolution notes**. They are required before you can mark a ticket **Returned**.
2. Set the status to **Returned** and click **Save update**. The employee is emailed that the laptop is ready, with your notes.
3. The employee clicks **Confirm laptop received**, which closes the ticket.

AssetTrack won't let you close a ticket from this screen before the employee confirms receipt. This keeps a clear record that the device actually got back to its owner.

## The Asset Register

Open **Asset Register** to see every laptop with its **Asset tag**, **Make / model**, **Assignee**, **Status**, **Age / warranty** and **Notes**. Click an asset tag to go to the tickets page.

The **Age / warranty** column is worked out for you:

- **Under warranty**: the warranty end date hasn't passed.
- **New (≤3yr)**: bought within the last three years.
- **Old (>3yr)**: older than three years.
- **Needs review**: no purchase date recorded.

### Add a laptop (owner, admin or manager)

1. Click **Add laptop**.
2. Enter the **Asset tag** (required), then **Make**, **Model** and **Serial number**.
3. Add the **Purchase date**, **Warranty end** and **Replacement cost**.
4. Choose a status: active, in repair, loaned or retired.
5. Add a **Status note** (for example, "In Use") and a **Condition note** if you like.
6. Click **Add laptop**.

To change a record, click **Edit**, update the fields and click **Save changes**. When a laptop leaves service, click **Retire**.

The add form has no assignee field. Assignees are filled in when you sync the register from SharePoint (see below).

## Settings (owner or admin)

### Ticket notifications

1. Go to **AssetTrack** > **Settings**.
2. Under **Notifications**, enter the email address that should hear about new tickets. To add more than one, separate them with commas, for example your IT officer and a backup.
3. Click **Save**. Leave the box empty to switch notifications off.

### Sync the register from SharePoint

If your firm already keeps its laptop list in a SharePoint or Microsoft List, AssetTrack can pull it in. You need a Microsoft account connected to FirmTrack. If you're asked to, connect or reconnect it from **My Account**.

1. Find your list. Either choose a site under **1. Site** and then a list under **2. List**, or paste the list's full web address into **Paste a list URL** and click **Find it**. Pasting is the best option for lists stored on a personal OneDrive.
2. Under **3. Map columns**, match each AssetTrack field to a column in your list: Asset tag (required), Serial number, Make, Model, Assignee (name or email), Purchase date, Warranty end date, Replacement cost, Status note and Condition note. Choose **Not mapped** for anything you don't track.
3. Set the **Ticket turnaround SLA (days)**. The default is 14 days.
4. Click **Save mapping**.
5. Under **Sync**, click **Sync now**.

After each sync, AssetTrack shows how many laptops were created, updated, skipped and removed, any errors, and any assignees it couldn't match to a FirmTrack user. Check those names against your user list.

## Reports (owner, admin or manager)

Open **Reports** for a quick view of how your laptops are doing:

- Headline figures: **Open tickets**, **Avg. turnaround**, **Overdue** tickets (past your SLA) and **Retirement candidates**.
- **Open tickets by status**.
- **Repair expenditure by category** and **by vendor**.
- **Internal vs. vendor repairs** and **Warranty vs. paid repairs**.
- **Repeat faults (2+ tickets)**, which flags laptops that keep coming back.
- **Retirement candidates (older than 3 years)**.
- Tickets exceeding your turnaround target.

## Tips

- Load the register first, by hand or by SharePoint sync, so staff can pick their laptop when reporting a problem.
- Always enter both cost estimates so AssetTrack can give you a repair-or-replace recommendation.
- Record warranty end dates. Repairs under warranty are cheaper, and the register flags them for you.
- Keep an eye on **Repeat faults**. A laptop that keeps coming back is often cheaper to replace.
- Add a backup notification email so tickets are still seen when your IT officer is on leave.

Ready to stop chasing laptop complaints across chat groups? Open **AssetTrack** in your FirmTrack sidebar and log your first laptop today.
