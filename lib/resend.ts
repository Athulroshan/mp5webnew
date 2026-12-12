/**
 * Resend Transactional Email Utility
 * Direct REST API client using native fetch (zero external npm dependency risks)
 */

export interface EmailAttachment {
  filename: string;
  content: string; // Base64 encoded string or data URL
  contentType?: string;
  contentId?: string; // Optional CID for inline <img src="cid:..." /> embedding
}

export interface SendEmailOptions {
  to: string | string[];
  cc?: string | string[];
  subject: string;
  html: string;
  text?: string;
  from?: string;
  replyTo?: string;
  attachments?: EmailAttachment[];
}

export interface ResendResponse {
  success: boolean;
  id?: string;
  error?: string;
}

/**
 * Strip CR/LF characters to prevent email header injection.
 */
function stripHeaderControlChars(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim();
}

function normalizeEmailList(input?: string | string[]): string[] {
  if (!input) return [];
  const rawList = Array.isArray(input) ? input : input.split(',');
  return rawList
    .map((item) => stripHeaderControlChars(item))
    .filter((item) => item.length > 0 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(item));
}

/**
 * Send an email using Resend REST API
 */
export async function sendResendEmail(options: SendEmailOptions): Promise<ResendResponse> {
  const apiKey = process.env.RESEND_API_KEY;

  if (!apiKey || apiKey.trim() === '') {
    return {
      success: false,
      error: 'RESEND_API_KEY is not configured in environment variables. Please set RESEND_API_KEY to send emails.',
    };
  }

  // Sender email must come from verified business domain config (never customer email)
  const rawFrom =
    options.from ||
    process.env.RESEND_FROM_EMAIL ||
    'MPSS Custom Studio <onboarding@resend.dev>';
  const fromEmail = stripHeaderControlChars(rawFrom);

  const recipients = normalizeEmailList(options.to);
  if (recipients.length === 0) {
    return {
      success: false,
      error: 'No valid recipient (TO) email address configured.',
    };
  }

  const ccRecipients = normalizeEmailList(options.cc);
  const safeSubject = stripHeaderControlChars(options.subject);

  // Format attachments for Resend (including optional content_id for inline CID display)
  const formattedAttachments = options.attachments?.map((att) => {
    let rawBase64 = att.content;
    const match = rawBase64.match(/^data:([^;]+);base64,(.+)$/);
    if (match) {
      rawBase64 = match[2];
    }
    const entry: Record<string, string> = {
      filename: stripHeaderControlChars(att.filename),
      content: rawBase64,
    };
    if (att.contentId) {
      entry.content_id = stripHeaderControlChars(att.contentId).slice(0, 127);
    }
    return entry;
  });

  const payload: Record<string, any> = {
    from: fromEmail,
    to: recipients,
    subject: safeSubject,
    html: options.html,
  };

  if (ccRecipients.length > 0) {
    payload.cc = ccRecipients;
  }

  if (options.text) {
    payload.text = options.text;
  }

  if (options.replyTo) {
    const cleanReplyTo = stripHeaderControlChars(options.replyTo);
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanReplyTo)) {
      payload.reply_to = cleanReplyTo;
    }
  }

  if (formattedAttachments && formattedAttachments.length > 0) {
    payload.attachments = formattedAttachments;
  }

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey.trim()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      const errMsg =
        data.message ||
        data.error ||
        `Resend API error (HTTP ${res.status}: ${res.statusText})`;
      console.error('[RESEND ERROR]', errMsg, data);
      return {
        success: false,
        error: errMsg,
      };
    }

    return {
      success: true,
      id: data.id,
    };
  } catch (err: any) {
    console.error('[RESEND NETWORK ERROR]', err);
    return {
      success: false,
      error: err.message || 'Network error while contacting Resend email service.',
    };
  }
}

/**
 * Builds the branded HTML email template for Custom T-shirt Enquiries
 */
export function buildTshirtEnquiryEmailHtml(params: {
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  requirements?: string;
  enquiryDate: string;
  garmentName: string;
  size: string;
  colors: { body: string; sleeves: string; collar: string };
  colorsNames: { body: string; sleeves: string; collar: string };
  placedItemsCount: number;
  itemsSummary: string[];
  notes?: string;
  price?: number;
}): string {
  const {
    customerName,
    customerEmail,
    customerPhone,
    requirements,
    enquiryDate,
    garmentName,
    size,
    colors,
    colorsNames,
    placedItemsCount,
    itemsSummary,
    notes,
    price,
  } = params;

  const itemsListHtml =
    itemsSummary && itemsSummary.length > 0
      ? itemsSummary
          .map(
            (item) =>
              `<li style="margin-bottom: 6px; color: #4A4540;">${item}</li>`
          )
          .join('')
      : '<li style="color: #7A746E; font-style: italic;">No custom logos or text placed.</li>';

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>New Custom T-shirt Design Enquiry</title>
</head>
<body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #F8F5F0; color: #1F1F1F;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: #F8F5F0; padding: 30px 10px;">
    <tr>
      <td align="center">
        <!-- Main Container -->
        <table role="presentation" width="100%" style="max-width: 640px; background-color: #FFFFFF; border-radius: 20px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.06); border: 1px solid #E6D6BD;">
          
          <!-- Header Banner -->
          <tr>
            <td style="background-color: #C8452A; padding: 28px 32px; text-align: left;">
              <div style="font-size: 11px; font-weight: 800; letter-spacing: 2px; text-transform: uppercase; color: #FFFFFF; opacity: 0.85; margin-bottom: 4px;">
                MY PROFILE SOURCING SOLUTIONS
              </div>
              <h1 style="margin: 0; font-size: 22px; font-weight: 800; color: #FFFFFF; line-height: 1.3;">
                New Custom T-Shirt Design Enquiry
              </h1>
              <div style="font-size: 13px; color: #FFFFFF; opacity: 0.9; margin-top: 6px;">
                Customer: <strong>${customerName}</strong> · Received: ${enquiryDate}
              </div>
            </td>
          </tr>

          <!-- Content Body -->
          <tr>
            <td style="padding: 32px;">
              
              <!-- Customer Information Box -->
              <div style="margin-bottom: 28px;">
                <h2 style="margin: 0 0 14px 0; font-size: 15px; font-weight: 800; text-transform: uppercase; letter-spacing: 1px; color: #C8452A; border-bottom: 2px solid #F3E6D3; padding-bottom: 6px;">
                  1. Customer Details
                </h2>
                <table role="presentation" width="100%" style="border-collapse: collapse; background-color: #FAF6F0; border-radius: 12px; padding: 12px;">
                  <tr>
                    <td style="padding: 10px 14px; font-size: 13px; color: #7A746E; width: 140px; font-weight: 600;">Full Name:</td>
                    <td style="padding: 10px 14px; font-size: 14px; color: #1F1F1F; font-weight: 700;">${customerName}</td>
                  </tr>
                  <tr>
                    <td style="padding: 10px 14px; font-size: 13px; color: #7A746E; font-weight: 600; border-top: 1px solid #EFE6D8;">Email Address:</td>
                    <td style="padding: 10px 14px; font-size: 14px; color: #1F1F1F; font-weight: 600; border-top: 1px solid #EFE6D8;">
                      <a href="mailto:${customerEmail}" style="color: #C8452A; text-decoration: none;">${customerEmail}</a>
                    </td>
                  </tr>
                  <tr>
                    <td style="padding: 10px 14px; font-size: 13px; color: #7A746E; font-weight: 600; border-top: 1px solid #EFE6D8;">Mobile Number:</td>
                    <td style="padding: 10px 14px; font-size: 14px; color: #1F1F1F; font-weight: 700; border-top: 1px solid #EFE6D8;">
                      <a href="tel:${customerPhone}" style="color: #1F1F1F; text-decoration: none;">${customerPhone}</a>
                    </td>
                  </tr>
                  <tr>
                    <td style="padding: 10px 14px; font-size: 13px; color: #7A746E; font-weight: 600; border-top: 1px solid #EFE6D8;">Enquiry Time:</td>
                    <td style="padding: 10px 14px; font-size: 13px; color: #4A4540; border-top: 1px solid #EFE6D8;">${enquiryDate}</td>
                  </tr>
                  ${
                    requirements
                      ? `
                  <tr>
                    <td style="padding: 10px 14px; font-size: 13px; color: #7A746E; font-weight: 600; border-top: 1px solid #EFE6D8; vertical-align: top;">Additional Requirements:</td>
                    <td style="padding: 10px 14px; font-size: 13px; color: #1F1F1F; border-top: 1px solid #EFE6D8; white-space: pre-wrap; font-style: italic;">${requirements}</td>
                  </tr>
                  `
                      : ''
                  }
                </table>
              </div>

              <!-- T-Shirt Customisation Details -->
              <div style="margin-bottom: 28px;">
                <h2 style="margin: 0 0 14px 0; font-size: 15px; font-weight: 800; text-transform: uppercase; letter-spacing: 1px; color: #C8452A; border-bottom: 2px solid #F3E6D3; padding-bottom: 6px;">
                  2. T-Shirt Design Specification
                </h2>
                <table role="presentation" width="100%" style="border-collapse: collapse; border: 1px solid #E6D6BD; border-radius: 12px; overflow: hidden;">
                  <tr style="background-color: #FBF3E8;">
                    <td style="padding: 10px 14px; font-size: 13px; font-weight: 700; color: #4A4540; width: 150px;">Garment Style:</td>
                    <td style="padding: 10px 14px; font-size: 14px; font-weight: 800; color: #1F1F1F;">${garmentName}</td>
                  </tr>
                  <tr>
                    <td style="padding: 10px 14px; font-size: 13px; font-weight: 600; color: #7A746E; border-top: 1px solid #E6D6BD;">Selected Size:</td>
                    <td style="padding: 10px 14px; font-size: 14px; font-weight: 700; color: #C8452A; border-top: 1px solid #E6D6BD;">Size ${size}</td>
                  </tr>
                  <tr style="background-color: #FFFDF9;">
                    <td style="padding: 10px 14px; font-size: 13px; font-weight: 600; color: #7A746E; border-top: 1px solid #E6D6BD;">Body Colour:</td>
                    <td style="padding: 10px 14px; font-size: 13px; color: #1F1F1F; border-top: 1px solid #E6D6BD;">
                      <span style="display: inline-block; width: 14px; height: 14px; background-color: ${colors.body}; border: 1px solid #CCC; border-radius: 3px; vertical-align: middle; margin-right: 6px;"></span>
                      <strong>${colorsNames.body}</strong> (${colors.body})
                    </td>
                  </tr>
                  <tr>
                    <td style="padding: 10px 14px; font-size: 13px; font-weight: 600; color: #7A746E; border-top: 1px solid #E6D6BD;">Sleeves Colour:</td>
                    <td style="padding: 10px 14px; font-size: 13px; color: #1F1F1F; border-top: 1px solid #E6D6BD;">
                      <span style="display: inline-block; width: 14px; height: 14px; background-color: ${colors.sleeves}; border: 1px solid #CCC; border-radius: 3px; vertical-align: middle; margin-right: 6px;"></span>
                      <strong>${colorsNames.sleeves}</strong> (${colors.sleeves})
                    </td>
                  </tr>
                  <tr style="background-color: #FFFDF9;">
                    <td style="padding: 10px 14px; font-size: 13px; font-weight: 600; color: #7A746E; border-top: 1px solid #E6D6BD;">Collar Colour:</td>
                    <td style="padding: 10px 14px; font-size: 13px; color: #1F1F1F; border-top: 1px solid #E6D6BD;">
                      <span style="display: inline-block; width: 14px; height: 14px; background-color: ${colors.collar}; border: 1px solid #CCC; border-radius: 3px; vertical-align: middle; margin-right: 6px;"></span>
                      <strong>${colorsNames.collar}</strong> (${colors.collar})
                    </td>
                  </tr>
                  ${
                    price
                      ? `
                  <tr>
                    <td style="padding: 10px 14px; font-size: 13px; font-weight: 600; color: #7A746E; border-top: 1px solid #E6D6BD;">Base Price / Unit:</td>
                    <td style="padding: 10px 14px; font-size: 13px; font-weight: 700; color: #1F1F1F; border-top: 1px solid #E6D6BD;">₹${price} / pc</td>
                  </tr>
                  `
                      : ''
                  }
                </table>
              </div>

              <!-- Customised Elements & Artwork -->
              <div style="margin-bottom: 28px;">
                <h2 style="margin: 0 0 14px 0; font-size: 15px; font-weight: 800; text-transform: uppercase; letter-spacing: 1px; color: #C8452A; border-bottom: 2px solid #F3E6D3; padding-bottom: 6px;">
                  3. Placed Graphics & Custom Text (${placedItemsCount} total)
                </h2>
                <div style="background-color: #FAF6F0; border-radius: 12px; padding: 16px 20px;">
                  <ul style="margin: 0; padding-left: 20px; font-size: 13px; line-height: 1.6;">
                    ${itemsListHtml}
                  </ul>
                  ${
                    notes
                      ? `
                  <div style="margin-top: 12px; padding-top: 12px; border-top: 1px dashed #E0D4C2; font-size: 12px; color: #7A746E;">
                    <strong>Design Notes:</strong> ${notes}
                  </div>
                  `
                      : ''
                  }
                </div>
              </div>

              <!-- Attachments notice -->
              <div style="background-color: #FFFDF9; border: 1px solid #C8452A; border-radius: 12px; padding: 18px 20px; text-align: center;">
                <div style="font-size: 14px; font-weight: 700; color: #C8452A; margin-bottom: 4px;">
                  📎 Attached High-Resolution Designs
                </div>
                <div style="font-size: 12px; color: #4A4540; line-height: 1.5;">
                  All 4 individual customized views (<strong>Front</strong>, <strong>Back</strong>, <strong>Left Sleeve</strong>, <strong>Right Sleeve</strong>) plus the full <strong>4-Side Composite Specification Sheet</strong> are attached to this email.
                </div>
              </div>

            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color: #FAF6F0; border-top: 1px solid #E6D6BD; padding: 20px 32px; text-align: center; font-size: 11px; color: #7A746E;">
              MPSS Sourcing Solutions · Tirupur Garment Manufacturing Hub · Tamil Nadu, India<br>
              This is an automated notification from the MPSS 2D Custom Design Studio.
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();
}

