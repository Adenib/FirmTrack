---
title: "How to Use HRTrack: Attendance, Leave, Performance and Payroll in One Place"
slug: how-to-use-hrtrack
excerpt: "Clock in with GPS, manage leave and other requests, track tasks and evaluations, and run payroll with payslips. A practical guide to HRTrack in FirmTrack."
---

Running the people side of a law firm can eat into the time you should be spending on matters. Who resumed late? Who is working from home today? How many leave days does the new associate have left? HRTrack brings attendance, staff requests, performance records and payroll into FirmTrack, side by side with the rest of your practice. This guide walks through each part, step by step, and explains who can do what.

## Finding HRTrack

1. Sign in to FirmTrack.
2. In the sidebar, expand **HRTrack**.
3. You will see **Attendance**, **Movement**, **Performance**, **Requests**, **Payroll** and **Reports**.

Clicking **HRTrack** itself opens the hub page, with cards for each section. The hub also has an **Evaluate Applications** card, which we cover briefly at the end.

Some actions depend on your role in FirmTrack (owner, admin, manager, hr, or regular staff). Where a button is restricted, we say so below.

## Attendance: clocking in and out

Attendance uses your device's location to record where you clocked in. FirmTrack checks your position against your firm's saved office locations and marks the day as **office** or **remote** automatically. Staff cannot simply choose "office" while sitting at home.

### Set up your office locations (owner, admin or hr)

Do this first. If no offices are saved, every clock-in is treated as remote.

1. Go to **HRTrack** > **Attendance** while physically at the office.
2. Under **Office Locations**, click **+ Add current location as office**.
3. Enter the **Office name** (for example, "Victoria Island HQ").
4. Set the **Radius (m)**. The default is 200 metres. Anyone clocking in within this distance counts as in the office.
5. Click **Save (uses your current GPS position)** and allow location access if your browser asks.

Repeat this at each branch. To delete an office, click **Remove** beside it.

### Clock in

1. Open **Attendance**. Your section is headed **My Attendance**.
2. Click **Clock In**. The button shows **Locating...** while it gets your position.
3. If you are within an office radius, you are clocked in as **office** right away.
4. If you are outside every office radius, FirmTrack asks for a note. A box appears saying "Remote — please provide a note". Type your reason, for example "Working from home, awaiting courier", and click **Clock In** again.

You cannot clock in twice. If you forgot to clock out yesterday, clock out first.

### Clock out

1. At the end of the day, open **Attendance**.
2. Click **Clock Out**. Your location is captured again and your hours are calculated.

### The Attendance Log

The **Attendance Log** at the bottom of the page shows the **Staff**, **Date**, **Clock In**, **Clock Out**, **Hours**, **Location**, **Status** and **Note** for each record.

1. Use the date box to see a single day.
2. Use the **All Staff** dropdown to focus on one person.
3. Click **↓ Export CSV** to download what you are viewing as a spreadsheet.

## WFH monitoring with the desktop agent

For staff clocked in as remote, HRTrack can check that work is still happening. This feature works only through the **FirmTrack desktop agent**, a small Windows app. It cannot run from the browser, so if the agent is not installed and set up, no work-from-home checks happen for that person.

### Set up the agent (each remote worker)

1. In the sidebar, go to **TimeTrack** > **Activity**.
2. In the **Desktop agent** box, click **Download desktop agent (Windows)** and install it.
3. Click **Generate new agent key**. Copy the key straight away, because it will not be shown again.
4. Open the agent's settings window, enter your **FirmTrack server URL** and paste your **API key**, then click **Save**.

Generate your own key rather than sharing one, because everything the agent sends is attributed to whoever owns the key.

### How the check works

- The agent only starts watching while you have an open **remote** clock-in. Office days and clocked-out time are ignored.
- Every few minutes it checks whether your computer has been idle. After about 30 minutes with no keyboard or mouse activity, a pop-up asks **"Are you still working from home?"** with one button: **Yes, still working**.
- Clicking the button confirms you are working. If you don't respond, the check stays unconfirmed.

### Where HR sees the results (owner, admin or hr)

1. Open **Attendance**. A section called **WFH Check-ins — Today** lists everyone who was prompted today and hasn't confirmed, with the time of the prompt.
2. Click **Refresh** to update the list.
3. The same people are also sent to owners, admins and HR users in an end-of-day digest email.

## Movement

Use **Movement** to log trips out of the office, such as a court appearance or a filing at the CAC. Fill in the destination, then click **Log movement**. Owners, admins, managers and HR approve or reject these entries. MovementTrack has its own full guide.

## Performance: tasks and evaluations

Open **Performance** to see the tabs **My Tasks**, **Assign Task** and **Evaluate**. Owners, admins and managers also see **All Tasks** and **Approvals**.

### Assign a task

1. Click **Assign Task**.
2. Enter the **Task title** and choose a priority: **Low priority**, **Medium priority**, **High priority** or **Urgent**.
3. Pick a due date and choose the person under **Assign to...**.
4. Add a **Description (optional)** and click **Assign task**.

### Move a task along

On **My Tasks**, use the dropdown on each task to change its status: open, in progress, review, done or cancelled. When the work is ready to be checked, set it to **review**. It then appears under **Approvals**, where an owner, admin or manager clicks **Approve** (marks it done) or **Reject** (sends it back to in progress). Only those roles can mark a task done once it has gone into review.

### Record an evaluation (owner, admin or manager)

1. Open the **Evaluate** tab.
2. Under **New evaluation**, choose **Select staff member...**, enter a **Period (e.g. Q3 2026)**, pick a star rating from 1 to 5 and add **Comments**.
3. Click **Save evaluation**.

Staff see their own evaluations on the same tab, under **Your evaluations**.

## Requests: leave, redeployment, grievance and exit

Open **Requests** to find four tabs: **Leave**, **Redeployment**, **Grievance** and **Exit**.

### Request leave

1. On the **Leave** tab, check your balances at the top. Each leave type shows something like "14 of 20 days".
2. Choose a **Leave type...**, then pick your start and end dates.
3. Optionally choose a **Relief officer** who will cover for you, and add a **Reason**.
4. Attach evidence if you have any, such as a medical note (PDF, Word or JPEG, up to 10MB).
5. Click **Request leave**.

New firms start with these leave types: Annual (20 days), Maternity (90), Compassionate (5), Sick (10), Study/Exams (10) and Unpaid (unlimited). Days are counted as calendar days from the start date to the end date, inclusive. FirmTrack will not accept a request that goes over your remaining balance.

### Other requests

- **Redeployment**: enter the **Requested assignment**, plus your current assignment and reason, then click **Request redeployment**.
- **Grievance**: enter a **Subject** and **Description**, then click **Raise grievance**. Only owners and admins (and you) can see a grievance.
- **Exit**: choose your last working day, add a reason if you wish, then click **Submit exit request**.

While a request is still pending, you can click **Withdraw** to cancel it.

### Review requests (owner, admin or manager)

1. Open the **Review** tab. The number beside it shows how many requests are pending.
2. Add optional **Notes**. For leave, you can also enter a **Leave allowance amount** in naira.
3. Click **Approve** or **Reject**.

Grievances can only be reviewed by owners and admins.

## Payroll (owner or admin)

### Set salaries

1. Open **Payroll** and click the **Salaries** tab.
2. Choose the **Employee**, enter the **Monthly salary (₦)** and the date it takes effect.
3. Click **Set salary**. The table shows each person's **Current Salary** and **Effective From** date.

### Run payroll

1. On the **Runs** tab, enter the **Period start**, **Period end** and **Pay date**, then click **New run**.
2. FirmTrack creates a draft run using each employee's current salary. Any approved leave allowance for leave starting within the period is added automatically.
3. Click the run to expand it. For each employee, click **Add deduction**, enter a **Deduction name** and **Amount**, then click **Save deductions**. Deductions cannot be more than the employee's gross pay.
4. When everything is right, click **Post run**. This records the payroll in your accounts and locks the run. If you made a mistake, click **Delete** to remove a draft before you post it.
5. After posting, use **View payslip** to open a PDF payslip, and **Send payslip** to email it. The button changes to **Resend payslip** once it has been sent.

Every staff member can open **Payroll** > **My Payslips** and click **View** to see their own payslips from posted runs.

## Reports

Open **Reports** for the **HRTrack Reports** page.

1. Click **This Week** or **Month to Date**, or pick your own **From** and **To** dates and click **Run**.
2. The table shows each staff member's **Office Days**, **Remote Days**, **Total Hours** and **Open Sessions** (clock-ins with no clock-out).
3. Scroll down to **Leave History** for every leave request with its dates, days, relief officer, allowance, evidence and status.

## Evaluate Applications

From the HRTrack hub, **Evaluate Applications** helps your firm compare AI tools with traditional work. Staff log task-by-task time comparisons on the **Daily Log** tab, and owners, admins, managers and HR build weighted scorecards on the **Scorecard** tab.

## Tips

- Save your office locations before staff start clocking in, otherwise every clock-in is recorded as remote.
- If **Open Sessions** keeps showing up in Reports, remind staff to clock out at the end of the day.
- Set salaries with the correct effective date before creating a payroll run, because the run uses whatever is on record for that period.
- Add the leave allowance when you approve leave, so the next payroll run picks it up automatically.

Ready to get your team's attendance, leave and payroll in order? Open **HRTrack** in your FirmTrack sidebar and set up your first office location today.
