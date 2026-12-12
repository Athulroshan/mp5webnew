/**
 * Modular Enquiry Notification & Backend Service Layer
 *
 * Email Notification Priority:
 *   1. Resend Transactional Email API (RESEND_API_KEY)
 *   2. Gmail SMTP via Nodemailer (GMAIL_USER + GMAIL_APP_PASSWORD)
 *   3. Google Apps Script Webhook (GOOGLE_APPS_SCRIPT_URL) — optional external relay
 *
 * Storage of enquiry records + images is handled in PostgreSQL + Private Storage
 * BEFORE sending emails, ensuring zero data loss if email fails and enabling retries.
 */
import nodemailer from 'nodemailer';
import { prisma } from '@/lib/prisma';
import { sendResendEmail } from '@/lib/resend';
import { StoredEnquiryFile, readEnquiryImageBuffer } from '@/lib/enquiry-storage';

export interface EnquiryDesignColors {
  body: string;
  sleeves: string;
  collar: string;
}

export interface EnquiryProductDetails {
  category: string;
  style: string;
  material: string;
}

export interface EnquiryEmailInput {
  id: string;
  enquiryNumber: string;
  fullName: string;
  email: string;
  phone: string;
  organisation: string;
  orderQuantity: string;
  sizesBreakdown: string;
  additionalNotes: string;
  productDetails: EnquiryProductDetails;
  designConfiguration: {
    colors: EnquiryDesignColors;
    colorsNames?: Partial<EnquiryDesignColors>;
    customisationSummary?: string;
    placedElements?: Array<{
      view: string;
      type: string;
      text?: string;
      font?: string;
      color?: string;
    }>;
  };
  generatedSamples: StoredEnquiryFile[];
  referenceImages: StoredEnquiryFile[];
  createdAt: Date | string;
}

export interface EnquiryNotificationResult {
  success: boolean;
  provider: string;
  messageId?: string;
  error?: string;
  statusCode?: number;
}

export interface EmailAttachmentBuffer {
  filename: string;
  label: string;
  kind: 'sample' | 'reference';
  buffer: Buffer;
  contentType: string;
  cid: string;
}

const MAX_EMAIL_ATTACHMENTS_BYTES = 18 * 1024 * 1024; // 18 MB raw bytes (~24 MB base64, safely inside Resend/SMTP limits)

function sanitizeHeaderValue(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim();
}

function isValidEmailAddress(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function parseEmailList(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((e) => sanitizeHeaderValue(e))
    .filter((e) => e.length > 0 && isValidEmailAddress(e));
}

function escapeHtml(str: unknown): string {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

export function getCompanyRecipientEmails(): string[] {
  return parseEmailList(
    process.env.ENQUIRY_RECIPIENT_EMAIL || process.env.ADMIN_NOTIFICATION_EMAIL
  );
}

export function getCompanyCcEmails(): string[] {
  return parseEmailList(process.env.ENQUIRY_CC_EMAIL);
}

export function getCompanyDisplayName(): string {
  return sanitizeHeaderValue(process.env.COMPANY_NAME || 'MPSS');
}

export function getAppBaseUrl(): string {
  const configured =
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.APP_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : process.env.VERCEL_URL
      ? `https://${process.env.VERCEL_URL}`
      : '');
  return configured.replace(/\/+$/, '');
}

/** @deprecated Use getCompanyRecipientEmails */
export function getAdminNotificationEmails(): string[] {
  return getCompanyRecipientEmails();
}

function formatDateTimeIst(dateValue: Date | string): string {
  const d = typeof dateValue === 'string' ? new Date(dateValue) : dateValue;
  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'full',
    timeStyle: 'medium',
    timeZone: 'Asia/Kolkata',
  }).format(Number.isNaN(d.getTime()) ? new Date() : d);
}

export function buildEnquirySubject(fullName: string, _organisation?: string): string {
  const cleanName = sanitizeHeaderValue(fullName);
  return `New Customer Enquiry – ${cleanName}`;
}

async function resolveAttachmentBuffers(
  samples: StoredEnquiryFile[],
  references: StoredEnquiryFile[],
  inMemoryBuffers?: Map<string, Buffer>
): Promise<{ attachments: EmailAttachmentBuffer[]; omittedDueToSize: boolean }> {
  const allFiles = [...samples, ...references];
  const resolved: EmailAttachmentBuffer[] = [];
  let totalBytes = 0;
  let omittedDueToSize = false;

  for (let i = 0; i < allFiles.length; i++) {
    const f = allFiles[i];
    let buf = inMemoryBuffers?.get(f.storagePath);
    let contentType = f.mimeType || 'image/jpeg';

    if (!buf) {
      try {
        const loaded = await readEnquiryImageBuffer(f.storagePath);
        buf = loaded.buffer;
        contentType = loaded.contentType || contentType;
      } catch (err: any) {
        console.warn(`[ENQUIRY EMAIL] Could not load stored file ${f.storagePath}:`, err?.message);
        continue;
      }
    }

    if (totalBytes + buf.length > MAX_EMAIL_ATTACHMENTS_BYTES) {
      omittedDueToSize = true;
      continue;
    }

    totalBytes += buf.length;
    resolved.push({
      filename: f.filename,
      label: f.label,
      kind: f.kind,
      buffer: buf,
      contentType,
      cid: `${f.kind}-${i}-${f.side || 'img'}`,
    });
  }

  return { attachments: resolved, omittedDueToSize };
}

function buildEnquiryEmailHtml(
  input: EnquiryEmailInput,
  attachments: EmailAttachmentBuffer[],
  omittedDueToSize: boolean,
  supportsCidEmbed: boolean
): string {
  const submittedAt = formatDateTimeIst(input.createdAt);
  const { colors, colorsNames, customisationSummary, placedElements } =
    input.designConfiguration;

  const formatColor = (key: keyof EnquiryDesignColors) => {
    const hex = colors[key] || '#ffffff';
    const cname = colorsNames?.[key];
    return cname && cname !== hex ? `${cname} (${hex})` : hex;
  };

  const sampleAttachments = attachments.filter((a) => a.kind === 'sample');
  const referenceAttachments = attachments.filter((a) => a.kind === 'reference');

  const sampleGridHtml =
    supportsCidEmbed && sampleAttachments.length > 0
      ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">
          ${sampleAttachments
            .reduce<EmailAttachmentBuffer[][]>((rows, item, idx) => {
              if (idx % 2 === 0) rows.push([item]);
              else rows[rows.length - 1].push(item);
              return rows;
            }, [])
            .map(
              (pair) => `<tr>${pair
                .map(
                  (att) => `<td width="50%" align="center" style="padding:6px;">
                    <div style="border:1px solid #E6D6BD;border-radius:12px;background:#FFFFFF;padding:8px;">
                      <img src="cid:${escapeHtml(att.cid)}" alt="${escapeHtml(att.label)}" width="100%" style="display:block;max-width:260px;height:auto;border-radius:8px;" />
                      <div style="padding-top:6px;font-size:12px;font-weight:700;color:#4A4540;">${escapeHtml(att.label)}</div>
                    </div>
                  </td>`
                )
                .join('')}${pair.length === 1 ? '<td width="50%"></td>' : ''}</tr>`
            )
            .join('')}
         </table>`
      : `<p style="font-size:13px;color:#4A4540;margin:0;">${sampleAttachments.length} generated custom design image(s) attached to this email.</p>`;

  const refListHtml =
    referenceAttachments.length > 0
      ? supportsCidEmbed
        ? `<div style="margin-top:16px;">
            <h3 style="margin:0 0 8px 0;font-size:13px;font-weight:700;color:#1F1F1F;text-transform:uppercase;">Uploaded Reference / Logo Images</h3>
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">
              ${referenceAttachments
                .reduce<EmailAttachmentBuffer[][]>((rows, item, idx) => {
                  if (idx % 2 === 0) rows.push([item]);
                  else rows[rows.length - 1].push(item);
                  return rows;
                }, [])
                .map(
                  (pair) => `<tr>${pair
                    .map(
                      (att) => `<td width="50%" align="center" style="padding:6px;">
                        <div style="border:1px solid #E6D6BD;border-radius:12px;background:#FFFFFF;padding:8px;">
                          <img src="cid:${escapeHtml(att.cid)}" alt="${escapeHtml(att.label)}" width="100%" style="display:block;max-width:220px;height:auto;border-radius:8px;" />
                          <div style="padding-top:6px;font-size:11px;font-weight:600;color:#4A4540;">${escapeHtml(att.label)}</div>
                        </div>
                      </td>`
                    )
                    .join('')}${pair.length === 1 ? '<td width="50%"></td>' : ''}</tr>`
                )
                .join('')}
            </table>
           </div>`
        : `<p style="font-size:13px;color:#4A4540;margin:10px 0 0 0;">${referenceAttachments.length} customer reference/logo image(s) attached.</p>`
      : '';

  const elementsHtml =
    placedElements && placedElements.length > 0
      ? `<ul style="margin:6px 0 0 18px;padding:0;font-size:13px;color:#1F1F1F;">
          ${placedElements
            .map(
              (el) =>
                `<li><strong>${escapeHtml(el.view)}</strong>: ${
                  el.type === 'text'
                    ? `Text "${escapeHtml(el.text || '')}" (${escapeHtml(el.font || 'Arial')}, ${escapeHtml(el.color || '#111')})`
                    : 'Uploaded Artwork / Logo'
                }</li>`
            )
            .join('')}
        </ul>`
      : '';

  const appUrl = getAppBaseUrl();
  const adminPortalPath = `/admin?tab=enquiries&ref=${encodeURIComponent(input.enquiryNumber)}`;
  const adminDeepLink = appUrl ? `${appUrl}${adminPortalPath}` : adminPortalPath;

  const sizeNoticeHtml = omittedDueToSize
    ? `<p style="margin:12px 0 0 0;padding:10px 12px;background:#FFF5F2;border:1px solid #C8452A;border-radius:8px;font-size:12px;color:#9A3412;">
        Some high-resolution files exceeded email attachment size limits. Sign in to the protected Admin Dashboard to preview and securely download all files for Enquiry <strong>${escapeHtml(input.enquiryNumber)}</strong>:
        <a href="${escapeHtml(adminDeepLink)}" style="color:#c2410c;font-weight:700;">Open Enquiry in Admin Portal</a>
      </p>`
    : '';

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"></head>
<body style="margin:0;padding:0;background-color:#FBF3E8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1F1F1F;line-height:1.5;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#FBF3E8;padding:28px 14px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:660px;background-color:#FFFFFF;border-radius:20px;overflow:hidden;border:1px solid #E6D6BD;">
          <tr>
            <td style="background-color:#FFFDF9;padding:26px 30px;border-bottom:3px solid #c2410c;">
              <div style="font-size:11px;font-weight:800;letter-spacing:1.4px;text-transform:uppercase;color:#c2410c;margin-bottom:4px;">MPSS Custom Design Studio</div>
              <h1 style="margin:0 0 6px 0;color:#1F1F1F;font-size:22px;font-weight:800;">
                ${escapeHtml(buildEnquirySubject(input.fullName, input.organisation))}
              </h1>
              <p style="margin:0;font-size:13px;color:#7A746E;">
                Enquiry ID: <strong>${escapeHtml(input.enquiryNumber)}</strong> &bull; Submitted: <strong>${escapeHtml(submittedAt)} (IST)</strong>
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:26px 30px;">
              <h2 style="margin:0 0 10px 0;font-size:14px;font-weight:800;color:#c2410c;text-transform:uppercase;letter-spacing:0.6px;">Customer Details</h2>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin-bottom:24px;background-color:#FAF6F0;border:1px solid #EFE6D8;border-radius:10px;">
                <tr><td style="padding:9px 14px;width:36%;font-size:13px;font-weight:600;color:#7A746E;border-bottom:1px solid #EFE6D8;">Full Name</td><td style="padding:9px 14px;font-size:14px;font-weight:700;border-bottom:1px solid #EFE6D8;">${escapeHtml(input.fullName)}</td></tr>
                <tr><td style="padding:9px 14px;font-size:13px;font-weight:600;color:#7A746E;border-bottom:1px solid #EFE6D8;">Email Address</td><td style="padding:9px 14px;font-size:14px;border-bottom:1px solid #EFE6D8;"><a href="mailto:${escapeHtml(input.email)}" style="color:#c2410c;text-decoration:none;font-weight:600;">${escapeHtml(input.email)}</a></td></tr>
                <tr><td style="padding:9px 14px;font-size:13px;font-weight:600;color:#7A746E;border-bottom:1px solid #EFE6D8;">Phone Number</td><td style="padding:9px 14px;font-size:14px;font-weight:600;border-bottom:1px solid #EFE6D8;">${escapeHtml(input.phone)}</td></tr>
                <tr><td style="padding:9px 14px;font-size:13px;font-weight:600;color:#7A746E;">Organisation / School</td><td style="padding:9px 14px;font-size:14px;">${escapeHtml(input.organisation) || '<em style="color:#A09890;">Not provided</em>'}</td></tr>
              </table>

              <h2 style="margin:0 0 10px 0;font-size:14px;font-weight:800;color:#c2410c;text-transform:uppercase;letter-spacing:0.6px;">Order Requirements</h2>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin-bottom:24px;background-color:#FAF6F0;border:1px solid #EFE6D8;border-radius:10px;">
                <tr><td style="padding:9px 14px;width:36%;font-size:13px;font-weight:600;color:#7A746E;border-bottom:1px solid #EFE6D8;">Order Quantity</td><td style="padding:9px 14px;font-size:14px;font-weight:700;color:#c2410c;border-bottom:1px solid #EFE6D8;">${escapeHtml(input.orderQuantity)}</td></tr>
                <tr><td style="padding:9px 14px;font-size:13px;font-weight:600;color:#7A746E;border-bottom:1px solid #EFE6D8;">Sizes Breakdown</td><td style="padding:9px 14px;font-size:14px;border-bottom:1px solid #EFE6D8;">${escapeHtml(input.sizesBreakdown) || '<em style="color:#A09890;">Not specified</em>'}</td></tr>
                <tr><td style="padding:9px 14px;font-size:13px;font-weight:600;color:#7A746E;">Additional Notes</td><td style="padding:9px 14px;font-size:14px;white-space:pre-wrap;">${escapeHtml(input.additionalNotes) || '<em style="color:#A09890;">None</em>'}</td></tr>
              </table>

              <h2 style="margin:0 0 10px 0;font-size:14px;font-weight:800;color:#c2410c;text-transform:uppercase;letter-spacing:0.6px;">Design Information</h2>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin-bottom:24px;background-color:#FAF6F0;border:1px solid #EFE6D8;border-radius:10px;">
                <tr><td style="padding:9px 14px;width:36%;font-size:13px;font-weight:600;color:#7A746E;border-bottom:1px solid #EFE6D8;">Product Category</td><td style="padding:9px 14px;font-size:14px;font-weight:700;border-bottom:1px solid #EFE6D8;">${escapeHtml(input.productDetails.category)}</td></tr>
                <tr><td style="padding:9px 14px;font-size:13px;font-weight:600;color:#7A746E;border-bottom:1px solid #EFE6D8;">Body Style &amp; Material</td><td style="padding:9px 14px;font-size:14px;border-bottom:1px solid #EFE6D8;">${escapeHtml(input.productDetails.style)} &bull; ${escapeHtml(input.productDetails.material)}</td></tr>
                <tr><td style="padding:9px 14px;font-size:13px;font-weight:600;color:#7A746E;border-bottom:1px solid #EFE6D8;">Selected Colours</td><td style="padding:9px 14px;font-size:13px;border-bottom:1px solid #EFE6D8;">
                  <div style="margin-bottom:3px;"><span style="display:inline-block;width:12px;height:12px;border-radius:3px;background-color:${escapeHtml(colors.body)};border:1px solid #C8BFB3;vertical-align:middle;margin-right:6px;"></span>Body: <strong>${escapeHtml(formatColor('body'))}</strong></div>
                  <div style="margin-bottom:3px;"><span style="display:inline-block;width:12px;height:12px;border-radius:3px;background-color:${escapeHtml(colors.sleeves)};border:1px solid #C8BFB3;vertical-align:middle;margin-right:6px;"></span>Sleeves: <strong>${escapeHtml(formatColor('sleeves'))}</strong></div>
                  <div><span style="display:inline-block;width:12px;height:12px;border-radius:3px;background-color:${escapeHtml(colors.collar)};border:1px solid #C8BFB3;vertical-align:middle;margin-right:6px;"></span>Collar: <strong>${escapeHtml(formatColor('collar'))}</strong></div>
                </td></tr>
                <tr><td style="padding:9px 14px;font-size:13px;font-weight:600;color:#7A746E;vertical-align:top;">Customisation Details</td><td style="padding:9px 14px;font-size:13px;">
                  <div>${escapeHtml(customisationSummary) || 'Standard plain colour customisation'}</div>
                  ${elementsHtml}
                </td></tr>
              </table>

              <h2 style="margin:0 0 10px 0;font-size:14px;font-weight:800;color:#c2410c;text-transform:uppercase;letter-spacing:0.6px;">Generated Design Previews</h2>
              ${sampleGridHtml}
              ${refListHtml}
              ${sizeNoticeHtml}
            </td>
          </tr>
          <tr>
            <td style="background-color:#FAF6F0;padding:16px 30px;border-top:1px solid #EFE6D8;text-align:center;">
              <p style="margin:0;font-size:12px;color:#7A746E;">
                Stored securely in MPSS Enquiries DB (${escapeHtml(input.enquiryNumber)}). Reply directly to reach ${escapeHtml(input.fullName)}.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export async function sendCompanyNotificationEmail(
  input: EnquiryEmailInput,
  inMemoryBuffers?: Map<string, Buffer>
): Promise<EnquiryNotificationResult> {
  const recipients = getCompanyRecipientEmails();
  if (recipients.length === 0) {
    return {
      success: false,
      provider: 'config',
      error:
        'ENQUIRY_RECIPIENT_EMAIL is not configured in environment variables.',
      statusCode: 500,
    };
  }

  const cleanCustomerEmail = sanitizeHeaderValue(input.email);
  if (!isValidEmailAddress(cleanCustomerEmail)) {
    return {
      success: false,
      provider: 'validation',
      error: 'Customer email address is invalid.',
      statusCode: 400,
    };
  }

  const ccRecipients = getCompanyCcEmails().filter(
    (ccEmail) => !recipients.includes(ccEmail)
  );
  const subject = buildEnquirySubject(input.fullName, input.organisation);
  const { attachments, omittedDueToSize } = await resolveAttachmentBuffers(
    input.generatedSamples,
    input.referenceImages,
    inMemoryBuffers
  );

  // Provider 1: Resend (with verified RESEND_FROM_EMAIL, TO company, CC personal, Reply-To customer, inline CID + file attachments)
  const resendKey = process.env.RESEND_API_KEY?.trim();
  if (resendKey) {
    const html = buildEnquiryEmailHtml(input, attachments, omittedDueToSize, true);
    const resendAttachments = attachments.map((att) => ({
      filename: att.filename,
      content: `data:${att.contentType};base64,${att.buffer.toString('base64')}`,
      contentType: att.contentType,
      contentId: att.cid,
    }));

    const res = await sendResendEmail({
      from: process.env.RESEND_FROM_EMAIL?.trim() || undefined,
      to: recipients,
      cc: ccRecipients.length > 0 ? ccRecipients : undefined,
      replyTo: cleanCustomerEmail,
      subject,
      html,
      attachments: resendAttachments,
    });

    if (res.success) {
      return { success: true, provider: 'resend', messageId: res.id || '' };
    }
    return {
      success: false,
      provider: 'resend',
      error: res.error || 'Resend email delivery failed.',
      statusCode: 502,
    };
  }

  // Provider 2: Gmail SMTP (Nodemailer) with embedded CID images + attachments
  const gmailUser = process.env.GMAIL_USER?.trim();
  const gmailPass = process.env.GMAIL_APP_PASSWORD?.trim();
  if (gmailUser && gmailPass) {
    try {
      const transporter = nodemailer.createTransport({
        service: 'gmail',
        auth: { user: gmailUser, pass: gmailPass },
      });

      const html = buildEnquiryEmailHtml(input, attachments, omittedDueToSize, true);
      const info = await transporter.sendMail({
        from: `"${getCompanyDisplayName()}" <${gmailUser}>`,
        to: recipients.join(', '),
        cc: ccRecipients.length > 0 ? ccRecipients.join(', ') : undefined,
        replyTo: cleanCustomerEmail,
        subject,
        html,
        attachments: attachments.map((att) => ({
          filename: att.filename,
          content: att.buffer,
          cid: att.cid,
          contentType: att.contentType,
        })),
      });

      return {
        success: true,
        provider: 'gmail-smtp',
        messageId: info.messageId || '',
      };
    } catch (err: any) {
      return {
        success: false,
        provider: 'gmail-smtp',
        error: err?.message || 'Gmail SMTP failed to deliver email.',
        statusCode: 502,
      };
    }
  }

  // Provider 3: Google Apps Script Relay (if configured)
  const gasUrl = process.env.GOOGLE_APPS_SCRIPT_URL?.trim();
  if (gasUrl && gasUrl.startsWith('https://script.google.com/')) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 25000);
    try {
      const designsMap: Record<string, string> = {};
      attachments
        .filter((a) => a.kind === 'sample')
        .forEach((att, idx) => {
          const keys = ['front', 'back', 'left', 'right'];
          const k = keys[idx] || `side_${idx}`;
          designsMap[k] = `data:${att.contentType};base64,${att.buffer.toString('base64')}`;
        });

      const response = await fetch(gasUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        redirect: 'follow',
        cache: 'no-store',
        signal: controller.signal,
        body: JSON.stringify({
          secret: process.env.GOOGLE_APPS_SCRIPT_SECRET?.trim() || '',
          submissionId: input.enquiryNumber,
          name: input.fullName,
          email: cleanCustomerEmail,
          phone: input.phone,
          organization: input.organisation,
          quantity: input.orderQuantity,
          sizes: input.sizesBreakdown,
          notes: input.additionalNotes,
          style: input.productDetails.style,
          colors: input.designConfiguration.colors,
          colorsNames: input.designConfiguration.colorsNames || {},
          designSummary: input.designConfiguration.customisationSummary || '',
          designs: designsMap,
        }),
      });
      const json = await response.json().catch(() => ({}));
      if (response.ok && json?.success) {
        return {
          success: true,
          provider: 'google-apps-script',
          messageId: json.enquiryId || input.enquiryNumber,
        };
      }
      return {
        success: false,
        provider: 'google-apps-script',
        error: json?.error || `Apps Script error (${response.status})`,
        statusCode: 502,
      };
    } catch (err: any) {
      return {
        success: false,
        provider: 'google-apps-script',
        error: err?.message || 'Google Apps Script relay failed.',
        statusCode: 502,
      };
    } finally {
      clearTimeout(timeoutId);
    }
  }

  return {
    success: false,
    provider: 'none',
    error:
      'Email provider is not configured. Set RESEND_API_KEY (recommended), or GMAIL_USER + GMAIL_APP_PASSWORD, or GOOGLE_APPS_SCRIPT_URL in environment variables.',
    statusCode: 500,
  };
}

/**
 * Send separate branded confirmation email to the customer (never CC company/personal emails).
 */
export async function sendCustomerConfirmationEmail(params: {
  fullName: string;
  email: string;
  enquiryNumber: string;
}): Promise<EnquiryNotificationResult> {
  const cleanCustomerEmail = sanitizeHeaderValue(params.email);
  if (!isValidEmailAddress(cleanCustomerEmail)) {
    return {
      success: false,
      provider: 'validation',
      error: 'Customer email address is invalid.',
      statusCode: 400,
    };
  }

  const cleanCustomerName = sanitizeHeaderValue(params.fullName) || 'Customer';
  const cleanEnquiryId = sanitizeHeaderValue(params.enquiryNumber);
  const companyName = getCompanyDisplayName();
  const subject = 'We Have Received Your Enquiry!';

  const plainText = [
    `Hello ${cleanCustomerName},`,
    '',
    'Thank you for choosing us!',
    '',
    'We have successfully received your custom design enquiry.',
    '',
    'Our team will review your requirements and get in touch with you shortly to discuss the next steps.',
    '',
    `Your enquiry reference number is: ${cleanEnquiryId}`,
    '',
    'We appreciate your interest and look forward to working with you!',
    '',
    'Best Regards,',
    companyName,
  ].join('\n');

  const html = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"></head>
<body style="margin:0;padding:0;background-color:#FBF3E8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1F1F1F;line-height:1.6;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#FBF3E8;padding:32px 14px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background-color:#FFFFFF;border-radius:20px;overflow:hidden;border:1px solid #E6D6BD;">
          <tr>
            <td style="background-color:#FFFDF9;padding:28px 32px;border-bottom:3px solid #c2410c;">
              <div style="font-size:11px;font-weight:800;letter-spacing:1.4px;text-transform:uppercase;color:#c2410c;margin-bottom:4px;">${escapeHtml(companyName)} &bull; Custom Design Studio</div>
              <h1 style="margin:0;color:#1F1F1F;font-size:22px;font-weight:800;">We Have Received Your Enquiry!</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:30px 32px;font-size:15px;color:#3A3530;">
              <p style="margin:0 0 14px 0;">Hello <strong>${escapeHtml(cleanCustomerName)}</strong>,</p>
              <p style="margin:0 0 14px 0;">Thank you for choosing us!</p>
              <p style="margin:0 0 14px 0;">We have successfully received your custom design enquiry.</p>
              <p style="margin:0 0 20px 0;">Our team will review your requirements and get in touch with you shortly to discuss the next steps.</p>
              <div style="margin:0 0 22px 0;padding:16px 20px;background-color:#FAF6F0;border:1px solid #E6D6BD;border-left:4px solid #c2410c;border-radius:10px;">
                <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.8px;color:#7A746E;margin-bottom:4px;">Enquiry Reference Number</div>
                <div style="font-size:18px;font-weight:800;color:#c2410c;font-family:monospace;">${escapeHtml(cleanEnquiryId)}</div>
              </div>
              <p style="margin:0 0 22px 0;">We appreciate your interest and look forward to working with you!</p>
              <p style="margin:0;color:#1F1F1F;">Best Regards,<br><strong>${escapeHtml(companyName)}</strong></p>
            </td>
          </tr>
          <tr>
            <td style="background-color:#FAF6F0;padding:14px 32px;border-top:1px solid #EFE6D8;text-align:center;">
              <p style="margin:0;font-size:11px;color:#7A746E;">Please keep your reference number (${escapeHtml(cleanEnquiryId)}) handy when following up with our team.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  // Provider 1: Resend
  const resendKey = process.env.RESEND_API_KEY?.trim();
  if (resendKey) {
    const res = await sendResendEmail({
      from: process.env.RESEND_FROM_EMAIL?.trim() || undefined,
      to: cleanCustomerEmail,
      // Explicitly NO cc so customer acknowledgement is never copied to personal monitoring email
      subject,
      html,
      text: plainText,
    });
    if (res.success) {
      return { success: true, provider: 'resend', messageId: res.id || '' };
    }
    return {
      success: false,
      provider: 'resend',
      error: res.error || 'Resend customer acknowledgement delivery failed.',
      statusCode: 502,
    };
  }

  // Provider 2: Gmail SMTP fallback
  const gmailUser = process.env.GMAIL_USER?.trim();
  const gmailPass = process.env.GMAIL_APP_PASSWORD?.trim();
  if (gmailUser && gmailPass) {
    try {
      const transporter = nodemailer.createTransport({
        service: 'gmail',
        auth: { user: gmailUser, pass: gmailPass },
      });
      const info = await transporter.sendMail({
        from: `"${companyName}" <${gmailUser}>`,
        to: cleanCustomerEmail,
        subject,
        html,
        text: plainText,
      });
      return {
        success: true,
        provider: 'gmail-smtp',
        messageId: info.messageId || '',
      };
    } catch (err: any) {
      return {
        success: false,
        provider: 'gmail-smtp',
        error: err?.message || 'Gmail SMTP failed to send customer acknowledgement.',
        statusCode: 502,
      };
    }
  }

  return {
    success: false,
    provider: 'none',
    error:
      'Email provider is not configured for customer acknowledgement. Set RESEND_API_KEY (recommended) or GMAIL_USER + GMAIL_APP_PASSWORD.',
    statusCode: 500,
  };
}

/** Backwards-compatible alias for company enquiry notification. */
export const sendEnquiryNotificationEmail = sendCompanyNotificationEmail;

export interface DispatchEmailsResult {
  enquiry: any;
  companyEmailResult: EnquiryNotificationResult | null;
  customerAckResult: EnquiryNotificationResult | null;
}

/**
 * Sends the company notification email (TO + CC + Reply-To + attachments)
 * for an existing persisted enquiry, updating database delivery status & attempt logs.
 * Never sends automatic acknowledgement emails to the customer.
 */
export async function deliverPendingEnquiryEmails(
  record: any,
  inMemoryBuffers?: Map<string, Buffer>,
  options?: { forceCompany?: boolean }
): Promise<DispatchEmailsResult> {
  const emailPayload: EnquiryEmailInput = {
    id: record.id,
    enquiryNumber: record.enquiryNumber,
    fullName: record.fullName,
    email: record.email,
    phone: record.phone,
    organisation: record.organisation,
    orderQuantity: record.orderQuantity,
    sizesBreakdown: record.sizesBreakdown,
    additionalNotes: record.additionalNotes,
    productDetails: (record.productDetails as any) || {
      category: 'Custom Apparel',
      style: 'Round Neck T-Shirt',
      material: '100% Cotton',
    },
    designConfiguration: (record.designConfiguration as any) || {
      colors: { body: '#ffffff', sleeves: '#ffffff', collar: '#ffffff' },
    },
    generatedSamples: (record.generatedSampleUrls as any) || [],
    referenceImages: (record.referenceImageUrls as any) || [],
    createdAt: record.createdAt,
  };

  const shouldSendCompany =
    Boolean(options?.forceCompany) || record.emailDeliveryStatus !== 'Sent';

  if (!shouldSendCompany) {
    return {
      enquiry: record,
      companyEmailResult: null,
      customerAckResult: null,
    };
  }

  const now = new Date();
  await prisma.customEnquiry.update({
    where: { id: record.id },
    data: {
      emailDeliveryStatus: 'Pending',
      emailAttempts: { increment: 1 },
      lastEmailAttemptAt: now,
    },
  });

  const companyRes = await sendCompanyNotificationEmail(emailPayload, inMemoryBuffers);

  const updated = await prisma.customEnquiry.update({
    where: { id: record.id },
    data: {
      emailDeliveryStatus: companyRes.success ? 'Sent' : 'Failed',
      emailMessageId: companyRes.messageId || record.emailMessageId || '',
      emailDeliveryError: companyRes.success
        ? ''
        : companyRes.error || 'Company email delivery failed',
    },
  });

  return {
    enquiry: updated,
    companyEmailResult: companyRes,
    customerAckResult: null,
  };
}
