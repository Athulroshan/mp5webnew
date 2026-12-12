# Google Sheets + Google Apps Script Temporary Enquiry Backend Setup

This connects your Custom Studio Enquiry Form (`components/CustomStudioEnquiryModal.tsx`) to Google Sheets and Email Notifications through the modular Next.js backend adapter (`lib/enquiry-service.ts`).

Architecture:
`CustomStudioEnquiryModal` → `/api/enquiry` → `lib/enquiry-service.ts` → **Google Apps Script Web App** → **Google Sheets + Email Notification**

---

## Step 1: Create the Google Sheet
1. Create a new Google Sheet in Google Drive (e.g., `MPSS Custom Studio Enquiries`).
2. You do **not** need to manually add column headers—the script automatically creates an `Enquiries` tab with formatted headers on the first submission.

## Step 2: Add the Google Apps Script Code
1. In your Google Sheet, click **Extensions → Apps Script**.
2. Delete any placeholder code in `Code.gs` and paste the entire contents of [`EnquiryWebhook.gs`](./EnquiryWebhook.gs).
3. Click **Save** (Ctrl+S).

## Step 3: Configure Script Properties (Keep Secrets Out of Code)
1. In the Apps Script editor, click **Project Settings** (gear icon on the left).
2. Scroll to **Script Properties** → **Add script property**:
   - **`NOTIFY_EMAIL`**: Your email address where enquiry notifications should be sent (e.g., `yourname@gmail.com`).
   - **`SHARED_SECRET`**: A strong random secret string (e.g., generate 32+ random characters). Must match `GOOGLE_APPS_SCRIPT_SECRET` in `.env.local` and Vercel.
   - **`SHEET_NAME`** *(optional)*: Sheet tab name (defaults to `Enquiries`).
3. Click **Save script properties**.

## Step 4: Deploy as a Web App
1. Click **Deploy → New deployment**.
2. Click the gear icon beside **Select type** and choose **Web app**.
3. Configure:
   - **Description**: `MPSS Enquiry Webhook`
   - **Execute as**: `Me`
   - **Who has access**: `Anyone` *(safe because `SHARED_SECRET` is required on every POST)*
4. Click **Deploy**, authorize Gmail & Sheets permissions when prompted, and copy the **Web App URL** (`https://script.google.com/macros/s/.../exec`).

> **Important:** Whenever you edit `Code.gs` later, deploy a **New version** under **Deploy → Manage deployments**.

## Step 5: Configure Environment Variables
Add these two variables to your local `.env.local` (for development) and in **Vercel → Project Settings → Environment Variables** (for production):

```env
GOOGLE_APPS_SCRIPT_URL="https://script.google.com/macros/s/YOUR_DEPLOYMENT_ID/exec"
GOOGLE_APPS_SCRIPT_SECRET="your-matching-random-shared-secret"
```

---

## Future Migration to Database Backend
To switch from Google Apps Script/Sheets to PostgreSQL/Prisma + Resend/SMTP in the future:
1. Open `lib/enquiry-service.ts`.
2. Add or swap the `EnquiryBackendAdapter` implementation inside `getEnquiryAdapter()`.
3. Neither `components/CustomStudioEnquiryModal.tsx` nor client validation needs to be changed.
