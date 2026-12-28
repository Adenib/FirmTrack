---
title: "How to Use TimeTrack: Log Billable Time, Quick Fees and Desktop Activity in FirmTrack"
slug: how-to-use-timetrack
excerpt: "Learn how to fill in your time sheet, run timers, record flat fees, convert desktop activity into entries and review hours per lawyer in TimeTrack."
---

Every hour you don't record is revenue your firm loses. TimeTrack is FirmTrack's time-recording module. It lets you log time against matters as you work, record flat fees, turn your computer activity into time entries, and see how many hours each lawyer has logged. This guide walks you through each part.

To get started, open **TimeTrack** in the sidebar. You'll see four pages: **Overview** (your time sheet), **Activity**, **Quick Fee** and **Reports**. There's also a **Settings** link at the top of the time sheet.

## Before you start

TimeTrack works best when a few things are already set up in **Admin**:

- **Matters**. Every time entry is recorded against a matter, so the matter has to exist first.
- **Lawyers**. Each fee earner needs a lawyer profile with their rates (A to E). The rate for a time entry is filled in automatically from the lawyer's rate for the matter's rate type.

If the **Lwyr** dropdown is empty, or the rate doesn't fill in automatically, ask your administrator to check the **Lawyers** page.

## Logging time on the Time Sheet

The **Time Sheet** (the **Overview** page) is where you'll spend most of your time. Each card on the page is one time entry row.

1. Under **Date**, check the date. It defaults to today.
2. Under **Matter**, start typing a matter ID or case name and pick the right matter from the list. **Client Name** fills in automatically.
3. Under **Lwyr**, choose the lawyer by nickname. The **Rate** fills in from that lawyer's rate for the matter's rate type.
4. Under **Task**, choose a task code if your firm uses them.
5. Under **Hours**, enter the time spent. You can type decimals such as 1.5, or hours and minutes such as 1:30.
6. Check the **Rate**. You can change it if you need to. **Amount** is calculated for you (hours × rate).
7. Optionally enter an **Expl. Code**, a narrative in **Explanation** (this is what the client will read, so write clearly), and any internal **Notes**.
8. Set **Billable** to **Billable** or **Non-Billable**, and **Hold** to **No Hold** or **Hold**.
9. Click **+ Add Row** for each additional entry. To remove a row, click the ✕ in its corner.
10. When you're finished, check the **Total** (hours and amount) at the bottom and click **Save**.

You'll see a message such as "Saved 3 time entries." Only rows with both a matter and hours are saved. If none qualify, FirmTrack tells you that each row needs a matter and hours.

### Using the timer

Every row has a **Timer** button. Click it to start the clock when you begin a task, and click it again to stop. When you stop it, the elapsed time is copied into **Hours** (rounded to two decimal places). You can run timers on several rows, one per piece of work.

### Your work is kept as a draft

Rows you haven't saved yet are stored as a draft in your browser. If you close the tab or move to another page, your rows will still be there when you come back. Running timers pause when you leave the page, but the time recorded so far is kept. The draft is cleared once you click **Save**.

## Linking a calendar event

If your firm uses CalenTrack, you can build an entry from a meeting or hearing that's already in the calendar.

1. In the **Calendar** field of a row, click **Link event...** and search for the event.
2. Select it. FirmTrack sets the **Date** to the event date and fills **Hours** with the event's length. If the event is linked to a matter, the **Matter** and rate are filled in too.
3. To remove the link, click the ✕ next to the event name.

### Draft with AI

If your firm has switched on AI drafting, a **✨ Draft with AI** button appears next to **Explanation** on any row linked to a calendar event. Click it and FirmTrack suggests a billing narrative, and a task code where one fits. Always read the suggestion and edit it before saving. It's a starting point, not the final word.

If you'd rather not see the button, click **Hide "Draft with AI" for me** under the page heading. This only affects you. You can bring the button back at any time.

## Reviewing saved entries

Your saved entries appear under **Saved Entries** below the time sheet. Use the filters to narrow the list:

- **From** and **To** dates
- **Lawyer**
- **Matter**

Click **Clear filters** to reset. Each entry shows its date, matter, lawyer, task, hours, rate, amount, whether it's billable, its status and its hold flag.

If you filter by a single matter, a **Matter Summary** card appears. It shows billable, non-billable and total hours, the amount, unbilled hours, fees and disbursements, accounts receivable, and the general retainer and trust balances. Click **Print** to print it, which is useful for partner reviews or client calls.

## Recording flat fees with Quick Fee

Some work is billed at a fixed price, such as a filing, a search or a fixed-fee review. For this, use **Quick Fee**:

1. Open **Quick Fee** in the sidebar.
2. For each row, set the **Date**, **Matter**, **Lwyr** and **Task**, and enter the **Amount**.
3. Optionally add an **Expl. Code** and **Explanation**, then set **Billable** and **Hold**.
4. Click **+ Add Row** for more fees, then **Save**.

Only rows with a matter and an amount above zero are saved.

## Turning computer activity into time with the Activity Log

Lawyers often forget to record short tasks. The **Activity** page helps by collecting what you worked on through the FirmTrack desktop agent for Windows.

1. Open **Activity**.
2. Under **Desktop agent**, click **Download desktop agent (Windows)** and install it.
3. Click **Generate new agent key** and copy the key straight away, because it's only shown once. Enter it into the desktop agent.
4. As you work, your activity appears on the page, showing the window title, the application, how long you spent on it and when.
5. Click **Convert to entry** on an item. Choose the matter, lawyer and task, and adjust the hours if needed. The rate and amount are calculated for you.
6. Click **Convert to time entry**.

Each key belongs to your own account, so generate your own key rather than sharing one with a colleague. Click **Show keys** to see your keys and when each was last used.

## Reports

Open **Reports** to see the hours logged by each lawyer:

1. Click **Month to Date** or **Year to Date**, or choose your own **From** and **To** dates and click **Run**.
2. Review the totals at the top: **Total Hours**, **Billable Hours** and **Billable Amount**.
3. The table below breaks these down by lawyer.

## Settings (owners and admins)

On the time sheet, click **Settings →** to open **TimeTrack Settings**. Owners and admins can tick **Enable AI-assisted drafting** and click **Save settings** to turn on the **Draft with AI** button for the whole firm. It's off by default.

## Tips

- Start a timer as soon as you pick up a file, and you'll never have to reconstruct your day.
- Write the **Explanation** as if the client is reading it, because they will.
- Use **Non-Billable** for internal work rather than leaving it out. Your productivity figures will be more accurate.
- Check the **Matter Summary** before you bill, so you can see unbilled hours and fees at a glance.
- Review the **Activity Log** at the end of each day, while you still remember the work.

Start logging your time in TimeTrack today and see how much more of your work you get paid for.
