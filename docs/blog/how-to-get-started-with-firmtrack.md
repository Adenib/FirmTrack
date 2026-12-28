---
title: "How to Get Started with FirmTrack: Sign-Up, Admin Setup and Your First Matter"
slug: how-to-get-started-with-firmtrack
excerpt: "A step-by-step walkthrough of registering your firm, logging in securely, finding your way around, and setting up users, lawyers, clients and matters."
---

This guide takes you from creating your firm's account to opening your first matter. We'll cover registration and approval, secure login, the dashboard and sidebar, the Admin area, your personal account settings, and how to put FirmTrack on your phone's home screen.

## Step 1: Register your firm

Every firm on FirmTrack is set up as an organisation, and the person who registers it becomes its **owner**.

1. Open the FirmTrack website and choose to sign up. You'll land on the **Create your account** page.
2. Enter your **Organization name**, for example your firm's trading name.
3. Enter your **Email** and choose a **Password** (at least 6 characters).
4. Add a **Phone number**. This is optional, but useful: FirmTrack uses the country code to set your firm's default currency, so a +234 number sets the default to NGN. You can change this later.
5. Tick the box to confirm you've read and agree to the **Terms of Service** and **Privacy Policy**.
6. Click **Create account**.

Prefer not to manage another password? Use **Sign up with Google** or **Sign up with Microsoft** instead. If you sign up this way, you'll see a short **One more step** page asking for your organisation name and phone number and the agreement checkbox. Click **Continue** to finish.

## Step 2: Wait for approval

To keep the platform secure, every new firm is reviewed by the FirmTrack team before it can be used. Once you register, you'll see an **Almost there** page saying your account is awaiting approval.

- You'll get an email once your firm has been approved. This usually doesn't take long.
- Click **Check again** to refresh the page and see whether you've been approved.
- If you try to log in before approval, you'll see the message "Your firm's account is awaiting approval".

## Step 3: Log in, and set up multi-factor authentication

1. Go to the **Log in** page and enter your **Email** and **Password**, then click **Log in**. You can also use **Continue with Google** or **Continue with Microsoft**.
2. If you've forgotten your password, click **Forgot password?**, enter your email and click **Send reset link**.

If your firm requires multi-factor authentication (MFA), the first time you log in you'll be taken to **Set up multi-factor authentication**:

1. Scan the QR code with an authenticator app such as Google Authenticator, Authy or 1Password. If you can't scan it, type in the code shown under the QR code.
2. Enter the **6-digit code** from the app and click **Verify and continue**.
3. FirmTrack then shows your **backup codes**. Each one can be used once if you ever lose your phone. Save them somewhere safe, because they won't be shown again. Then click **I've saved these codes -- continue**.

After that, each login asks for the **6-digit code** from your app on the **Two-factor verification** screen. If you don't have your phone, click **Use a backup code instead**. Signing in with a backup code removes your old authenticator, so you'll be asked to set up MFA again straight away.

## Step 4: Find your way around

### The dashboard

After you log in, you'll land on the **Dashboard**. It greets you with your firm's name and plan, and shows your **role**, the number of **active modules** and your **email**.

Owners and admins also see a **Firm Performance** section with useful numbers:

- **Billing this month**: invoiced, collected and outstanding amounts
- **Trust account balance**: client funds currently held
- **Team productivity this month**: billable hours against total hours logged, plus utilisation
- **Matters**: how many are active and how many were opened this month
- **Top clients by revenue this year**

The cards you see depend on your firm's modules.

### The sidebar

The sidebar on the left is how you move around FirmTrack. At the top are **Dashboard** and **New Matter**. Below them are the modules: **TimeTrack**, **BillTrack**, **AccountTrack**, **DocTrack**, **HRTrack**, **AITrack**, **AssetTrack**, **ProcureTrack**, **CalenTrack** and **Admin**. Click a module to expand it and see its pages. Hover over a module for a short description of what it does.

- **Owners and admins** see every module. A module your firm hasn't subscribed to is marked **Locked**. Clicking it opens an upgrade window where you choose a tier and pay with Paystack.
- **Everyone else** only sees the modules the firm has subscribed to.

At the bottom of the sidebar you'll find your email and role, plus links to **My Account**, sign out, and **Get Support**. On a phone, tap the menu icon to open the sidebar.

## Step 5: Set up your firm in Admin

Open **Admin** in the sidebar. The **Overview** page shows a card for each admin task. Most of these settings are limited to the **owner** and **admin** roles.

### Users and roles

1. Open **Users**.
2. Enter the person's **Email** and a **Temporary password**, and choose a role: **Staff**, **Manager**, **Accounts**, **HR** or **Admin**.
3. Click **Add team member**, then share the temporary password with them securely.

From the same list you can change someone's role, **Deactivate** or **Reactivate** them, use **Sign out everywhere** to end all their sessions, or **Reset MFA** if they've lost their phone. You can't change the owner's role or your own.

### Lawyers

Fee earners need a lawyer profile so their time can be billed at the right rates.

1. Open **Lawyers**.
2. Link the profile to a FirmTrack user, then enter their **Full name**, **Nickname** and **Initials**. You can also choose a category and a status.
3. Under **Rates (A–E)**, pick a rate, enter the **Amount (NGN)**, then click **Add rate**. Repeat for each rate type you use.
4. Click **Add lawyer**.

Further down the page, **Internal cost rates** let you set a cost per hour by grade or per lawyer. These rates are used only for profitability reporting in AccountTrack.

The **Accounts Staff** page does the same for your accounts team.

### Clients

Open **Clients**, enter the **Client name**, and optionally a company, email, phone number and billing currency. Then click **Add client**.

### Matters

Click **New Matter** in the sidebar.

1. Under **Client**, search for an existing client, or create a new one right there.
2. Complete the **Conflict of Interest Check**. Enter the names to check, such as the client, opposing party and related parties, then click **Run conflict search**. Review any matches, then tick **I have reviewed these results and confirm there is no conflict of interest**.
3. Fill in **Matter Details**. The **Case Name / Matter Name** is required. **Matter ID** is generated automatically if you leave it blank. You can also set the **Law Type**, **Status**, **Billing Currency**, and the **Responsible Lawyer** and **Assigned Lawyer**.
4. Choose a **Rate Type**: **Rate A** (Standard), **B** (Negotiated), **C** (Retainer), **D** (Government) or **E** (Pro Bono). Add lawyer assignments if you need them.
5. Click **Create matter**. The button stays disabled until the conflict check is confirmed.

### Import Data

Moving from spreadsheets? Open **Import Data**, choose **clients** or **employees**, click **Download template**, fill it in, and upload the CSV. Check the preview, then click **Import**. Importing never overwrites existing records, so importing the same file twice will create duplicates.

### Branding, security and backup

- **Organization Branding**: upload your firm's logo (PNG, JPEG or WEBP, up to 2MB). It appears in your sidebar and on invoices you send to clients.
- **Security Settings**: switch on **Require multi-factor authentication** so everyone in the firm must set up an authenticator app at their next login.
- **Security Log**: review login attempts, logouts, password resets and user-management actions. You can filter by event type.
- **Backup & Restore**: click **Download backup** to get a single .zip file of all your firm's data and stored files. A restore always creates a brand-new organisation. It never overwrites your existing one.

### Billing & Pricing

Open **Billing & Pricing** to use the **Pricing calculator**. Set your team size and tier (**Basic**, **Standard** or **Elite**), tick the modules you want, accept the policies, and click **Subscribe now** to pay with Paystack. The team size slider is only an estimate: you're billed for your firm's actual active users. Annual billing can't be bought at checkout yet, so choose **Monthly**.

## Step 6: Personalise My Account

Click **My Account** at the bottom of the sidebar. Under **Connected sign-in methods** you can **Connect Google** or **Connect Microsoft** alongside your email and password, or **Disconnect** a method you no longer use. You can't remove your only sign-in method. If you use Microsoft and DocTrack shows a warning about file, email or SharePoint linking, click **Reconnect**. This page also has a switch for the **AITrack daily inbox digest**, which sends you a daily summary of your unread Outlook mail.

## Step 7: Install FirmTrack on your phone

FirmTrack can be installed as an app, with no app store needed.

1. Open FirmTrack in your phone's browser and log in.
2. On Android with Chrome, open the browser menu and choose **Install app** or **Add to Home screen**. On iPhone with Safari, tap **Share**, then **Add to Home Screen**.
3. Open FirmTrack from its new icon. It opens full-screen and goes straight to your dashboard.

The exact wording of these menu options depends on your browser.

## Tips

- Set up **Lawyers** with their rates before anyone logs time. Time entries pick up the rate automatically.
- Turn on **Require multi-factor authentication** early, before your whole team is onboarded.
- Download a backup regularly and store it somewhere secure.
- Use **Get Support** in the sidebar whenever you're stuck. A real person will reply.

Ready to go? Register your firm today and have your team logging time by tomorrow.
