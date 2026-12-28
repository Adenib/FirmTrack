---
title: "How to Use DocTrack: Matter-Linked Documents, Versions, and Microsoft 365"
slug: how-to-use-doctrack
excerpt: "Upload documents against matters, keep a clean version history, and link files from OneDrive, Outlook, and SharePoint, all inside FirmTrack's DocTrack."
---

Every law firm knows the feeling: the signed engagement letter is "somewhere" in someone's inbox, the latest draft of the pleadings is on a colleague's laptop, and nobody is sure which version went to the client. DocTrack is FirmTrack's answer to that. It keeps your documents tied to the matters they belong to, records every new version, and lets you link files and emails you already keep in Microsoft 365, so you are not copying everything twice.

This guide walks you through everything DocTrack does today, step by step.

## Before you start

- Your firm needs DocTrack enabled on its FirmTrack subscription. If you don't see **DocTrack** in the sidebar, ask your firm's owner or admin.
- In the sidebar, DocTrack has two pages: **Documents** (where you'll spend most of your time) and **Settings** (for the retention policy, which only owners and admins can manage).
- To link files from OneDrive, Outlook, or SharePoint, you'll need to connect your Microsoft account first. We cover that further down.

## Who can see what

DocTrack is a little stricter than the rest of FirmTrack, on purpose, because client documents are sensitive:

- **Documents linked to a matter** are visible only to that matter's responsible lawyer, plus the firm's owners and admins.
- **Firm-wide documents** (anything not linked to a matter, such as templates, policies, or precedents) are visible to everyone in the firm who uses DocTrack.
- **Deleting** a document is limited to the person who uploaded it, or an owner or admin.

So if a colleague says they can't see a file you uploaded, check whether it's linked to a matter where they aren't the responsible lawyer.

## Uploading a document

1. Open **DocTrack** in the sidebar and go to **Documents**.
2. In the **Upload a document** box, enter a **Title**. This is required, and it's what people will search for, so make it descriptive (for example, "Statement of Claim, filed copy").
3. Optionally add a **Category**, such as "Pleadings", "Correspondence", or "Contracts". It's free text, so agree on a few standard categories within your firm.
4. In the matter box, start typing a matter ID or case name and pick the matter from the list. Leave it blank if this is a firm-wide document.
5. Choose the file.
6. Click **Upload**.

The document appears in the list below, showing its matter (or "Firm-wide"), its category, and the version number, filename, and size.

DocTrack accepts PDF, Word (DOC and DOCX), Excel (XLS and XLSX), PowerPoint (PPT and PPTX), plain text, CSV, JPEG, and PNG files, up to 25MB each. If you see "Unsupported file type", convert the file to one of these formats first.

## Finding documents

Above the document list you'll find two filters:

1. **Search by title...** narrows the list as you type.
2. **Filter by matter...** lets you pick one matter and see only its documents. Click **Clear matter filter** to go back to the full list.

The list shows the newest documents first.

## Working with versions

Drafts change, and DocTrack keeps every version so you never have to wonder what changed between them.

1. Find the document in the list and click **Versions**.
2. You'll see every version: its number (v1, v2, and so on), the filename, size, and when it was uploaded.
3. To add a newer draft, click **Upload new version** and choose the file.

The document keeps its title and matter, and the latest version becomes the one you get when you click **Download**. Earlier versions stay in the history. Click **Hide versions** to collapse the panel.

Anyone who can see the document can upload a new version, so the team working on a matter can keep its documents current without handing files around by email.

## Downloading, reviewing, and deleting

Each uploaded document has a few actions on the right:

- **Download** opens the latest version in a new tab.
- **Review with AI** sends you to AITrack with that document selected, if your firm uses AITrack for AI-assisted review.
- **Delete** removes the document from DocTrack. FirmTrack doesn't permanently erase the stored files when you do this, but there's no undo button on the page, so double-check before you click.

DocTrack also keeps an audit trail behind the scenes, recording activity like uploads, downloads, and deletions.

## Connecting your Microsoft account

Before you can link anything from Microsoft 365, connect your Microsoft account to FirmTrack:

1. At the bottom of the sidebar, click **My Account**.
2. Under **Connect another method**, click **Connect Microsoft** and sign in on Microsoft's consent screen.
3. If Microsoft is already connected but you see a note like "File linking (DocTrack) not enabled for this connection" (or the same for email or SharePoint linking), click **Reconnect** to grant the extra access.

Each person connects their own account, so you'll only ever browse files, sites, and emails that you can access yourself.

## Linking a file from OneDrive

Linking is different from uploading. DocTrack saves a reference to the file, not a copy, so OneDrive stays the "source of truth" and any edits made there are always current.

1. On the **Documents** page, click **Link from OneDrive**.
2. Browse your folders in the **Link a file from OneDrive** panel. Click a folder to open it, and **← Back** to go up a level.
3. Click the file you want.
4. Adjust the **Title** if needed (it defaults to the filename) and optionally choose a matter.
5. Click **Link file**. If you picked the wrong one, click **Choose a different file**.

Linked documents carry a small **OneDrive** label in the list. Instead of Download and Versions, they have a **View in OneDrive** button, because versioning for linked files happens in Microsoft 365, not in FirmTrack.

## Linking a file from SharePoint

1. Click **Link from SharePoint**.
2. In the **Link a file from SharePoint** panel, type in **Search sites...** and press Enter, or just pick a site from the list.
3. Browse the site's folders and click the file you want. Use **← Back** to step out of a folder, or out of the site entirely.
4. Confirm the **Title**, optionally link a matter, and click **Link file**.

These documents show a **SharePoint** label and a **View in SharePoint** button.

## Linking an email from Outlook

This is a favourite for litigation and transactional teams. You can attach an important client email to the matter in seconds.

1. Click **Link from Outlook**.
2. Your recent messages appear in the **Link an email from Outlook** panel. To find a specific one, type in **Search subject/sender...** and press Enter. Messages with a paperclip have attachments.
3. Click the email you want.
4. The **Title** defaults to the email subject. Change it if you like, and optionally choose a matter.
5. If the email has attachments, tick any under **Also import as stored documents**. Each ticked attachment becomes its own regular DocTrack document, with versions and downloads.
6. Tick **Also save a permanent copy of this email** if you want FirmTrack to store a copy of the email itself. This is a good idea for anything you might need as evidence later, since the plain link depends on the email still being in the mailbox.
7. Click **Link email**.

The email shows up with an **Outlook** label and a **View in Outlook** button.

## Setting a retention policy (owners and admins)

1. Go to **DocTrack**, then **Settings**.
2. Enter a **Retention period (days)**, or leave it blank to keep every document indefinitely (the default).
3. Click **Save settings**.

Documents older than the retention period are archived automatically each day. They're soft-deleted, never permanently removed. Most firms leave this blank unless they have a clear records policy.

## Tips

- **Always link to a matter when you can.** It keeps documents organised and protects confidentiality automatically.
- **Use versions instead of new uploads.** Uploading "Final v3 REAL final" as a separate document defeats the purpose.
- **Agree on categories.** A short list such as Pleadings, Correspondence, Contracts, and Court Processes makes everyone's searches faster.
- **Save a permanent copy of key emails.** Links can break if someone tidies their mailbox, but a saved copy stays.
- **Can't link from Microsoft?** Go back to **My Account** and look for a **Reconnect** button.

Open **DocTrack** today and upload the documents for your busiest matter first. You'll feel the difference within a week.
