import { NextRequest, NextResponse } from 'next/server';
import nodemailer from 'nodemailer';
import { prisma } from '@/lib/prisma';

// Basic in-memory rate limiting to prevent spam and flooding
const rateLimitMap = new Map<string, { count: number; lastTime: number }>();

function isRateLimited(identifier: string): boolean {
  const now = Date.now();
  const entry = rateLimitMap.get(identifier);

  // Clean up entries older than 10 minutes periodically
  if (rateLimitMap.size > 500) {
    for (const [k, v] of rateLimitMap.entries()) {
      if (now - v.lastTime > 600000) rateLimitMap.delete(k);
    }
  }

  if (!entry) {
    rateLimitMap.set(identifier, { count: 1, lastTime: now });
    return false;
  }

  // If submitted again within 5 seconds -> duplicate / rate limited
  if (now - entry.lastTime < 5000) {
    return true;
  }

  // Max 5 submissions per 60 seconds
  if (now - entry.lastTime < 60000) {
    if (entry.count >= 5) {
      return true;
    }
    entry.count += 1;
    entry.lastTime = now;
    return false;
  }

  // Reset window
  rateLimitMap.set(identifier, { count: 1, lastTime: now });
  return false;
}

/**
 * HTML-escape helper to prevent HTML injection in emails
 */
function escapeHtml(str: any): string {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    // ── 1. Honeypot check (anti-bot) ──────────────────────────────────────────
    // If hidden honeypot field is filled, silently acknowledge without sending email
    if (body.hp || body.honeypot || body.company_fax) {
      return NextResponse.json({
        success: true,
        message: 'Enquiry received successfully.',
      });
    }

    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim() : '';
    const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
    const organization = typeof body.organization === 'string' ? body.organization.trim() : '';
    const quantity = typeof body.quantity === 'string' ? body.quantity.trim() : String(body.quantity || '');
    const sizes = typeof body.sizes === 'string' ? body.sizes.trim() : '';
    const notes = typeof body.notes === 'string' ? body.notes.trim() : '';
    const style = typeof body.style === 'string' ? body.style.trim() : 'Round neck';
    const colors = body.colors || { body: '#ffffff', sleeves: '#ffffff', collar: '#ffffff' };
    const designs = body.designs || {};

    // ── 2. Server-side validation ─────────────────────────────────────────────
    if (!name || name.length < 2) {
      return NextResponse.json(
        { success: false, error: 'Full Name is required (minimum 2 characters).' },
        { status: 400 }
      );
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email || !emailRegex.test(email)) {
      return NextResponse.json(
        { success: false, error: 'A valid email address is required.' },
        { status: 400 }
      );
    }

    if (!phone || phone.replace(/\D/g, '').length < 7) {
      return NextResponse.json(
        { success: false, error: 'A valid contact phone number is required.' },
        { status: 400 }
      );
    }

    if (!quantity) {
      return NextResponse.json(
        { success: false, error: 'Order quantity is required.' },
        { status: 400 }
      );
    }

    // ── 3. Rate limiting check ────────────────────────────────────────────────
    const clientIp =
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      req.headers.get('x-real-ip') ||
      'unknown-ip';
    const rateLimitKey = `${clientIp}:${email.toLowerCase()}`;

    if (isRateLimited(rateLimitKey)) {
      return NextResponse.json(
        {
          success: false,
          error: 'Too many requests received in a short period. Please wait a moment and try again.',
        },
        { status: 429 }
      );
    }

    // ── 4. Save to Database (Prisma ContactInquiry) ──────────────────────────
    let inquiryId: string | null = null;
    try {
      const saved = await prisma.contactInquiry.create({
        data: {
          name,
          email,
          phone,
          service: 'Custom T-Shirt Studio',
          message: `Style: ${style} | Quantity: ${quantity} | Sizes: ${sizes || 'N/A'}\nColours: Body ${colors.body}, Sleeves ${colors.sleeves}, Collar ${colors.collar}\nNotes: ${notes || 'None'}\nOrganization: ${organization || 'None'}`,
          status: 'new',
        },
      });
      inquiryId = saved.id;
    } catch (dbErr: any) {
      console.warn('[ENQUIRY API] Database record warning:', dbErr?.message);
    }

    // ── 5. Attempt Email Notification if Credentials Configured ───────────────
    // Email delivery can be updated/enabled whenever credentials are ready.
    // Submission and design downloads succeed immediately regardless.
    const gmailUser = process.env.GMAIL_USER;
    const gmailPass = process.env.GMAIL_APP_PASSWORD;
    let emailSent = false;
    let messageId: string | null = null;

    if (gmailUser && gmailPass && gmailUser.trim() !== '' && gmailPass.trim() !== '') {
      try {
        const attachments: Array<{
          filename: string;
          content: Buffer;
          cid: string;
          contentType: string;
        }> = [];

        const sideEntries: Array<{ key: 'front' | 'back' | 'left' | 'right'; label: string; cid: string }> = [
          { key: 'front', label: 'Front View', cid: 'front-design' },
          { key: 'back', label: 'Back View', cid: 'back-design' },
          { key: 'left', label: 'Left Sleeve', cid: 'left-design' },
          { key: 'right', label: 'Right Sleeve', cid: 'right-design' },
        ];

        for (const side of sideEntries) {
          const dataUrl = designs[side.key];
          if (typeof dataUrl === 'string' && dataUrl.startsWith('data:image/')) {
            const matches = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
            if (matches && matches[2]) {
              const buffer = Buffer.from(matches[2], 'base64');
              attachments.push({
                filename: `tshirt-${side.key}.jpg`,
                content: buffer,
                cid: side.cid,
                contentType: matches[1] || 'image/jpeg',
              });
            }
          }
        }

        const receivedDate = new Intl.DateTimeFormat('en-IN', {
          dateStyle: 'full',
          timeStyle: 'medium',
          timeZone: 'Asia/Kolkata',
        }).format(new Date());

        const emailHtml = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Custom T-shirt Enquiry</title>
</head>
<body style="margin: 0; padding: 0; background-color: #FBF3E8; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1F1F1F; line-height: 1.5;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color: #FBF3E8; padding: 32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width: 640px; background-color: #FFFFFF; border-radius: 20px; overflow: hidden; border: 1px solid #E6D6BD; box-shadow: 0 4px 20px rgba(0,0,0,0.05);">
          <tr>
            <td style="background-color: #FFFDF9; padding: 28px 32px; border-bottom: 3px solid #c2410c;">
              <h1 style="margin: 0 0 6px 0; color: #c2410c; font-size: 24px; font-weight: 800; letter-spacing: -0.5px;">
                Custom T-shirt Enquiry
              </h1>
              <p style="margin: 0; font-size: 13px; color: #7A746E;">
                Received on: <strong>${escapeHtml(receivedDate)} (IST)</strong>
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding: 28px 32px;">
              <h2 style="margin: 0 0 12px 0; font-size: 16px; font-weight: 700; color: #1F1F1F; text-transform: uppercase; letter-spacing: 0.5px;">
                Customer Details
              </h2>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse: collapse; margin-bottom: 28px; background-color: #FAF6F0; border-radius: 12px; overflow: hidden; border: 1px solid #EFE6D8;">
                <tr>
                  <td style="padding: 10px 16px; width: 38%; font-size: 13px; font-weight: 600; color: #7A746E; border-bottom: 1px solid #EFE6D8;">Full Name</td>
                  <td style="padding: 10px 16px; font-size: 14px; font-weight: 700; color: #1F1F1F; border-bottom: 1px solid #EFE6D8;">${escapeHtml(name)}</td>
                </tr>
                <tr>
                  <td style="padding: 10px 16px; font-size: 13px; font-weight: 600; color: #7A746E; border-bottom: 1px solid #EFE6D8;">Email Address</td>
                  <td style="padding: 10px 16px; font-size: 14px; color: #1F1F1F; border-bottom: 1px solid #EFE6D8;">
                    <a href="mailto:${escapeHtml(email)}" style="color: #c2410c; text-decoration: none; font-weight: 600;">${escapeHtml(email)}</a>
                  </td>
                </tr>
                <tr>
                  <td style="padding: 10px 16px; font-size: 13px; font-weight: 600; color: #7A746E; border-bottom: 1px solid #EFE6D8;">Phone Number</td>
                  <td style="padding: 10px 16px; font-size: 14px; font-weight: 600; color: #1F1F1F; border-bottom: 1px solid #EFE6D8;">${escapeHtml(phone)}</td>
                </tr>
                <tr>
                  <td style="padding: 10px 16px; font-size: 13px; font-weight: 600; color: #7A746E;">Organisation / School</td>
                  <td style="padding: 10px 16px; font-size: 14px; color: #1F1F1F;">${escapeHtml(organization) || '<em style="color:#A09890;">Not provided</em>'}</td>
                </tr>
              </table>

              <h2 style="margin: 0 0 12px 0; font-size: 16px; font-weight: 700; color: #1F1F1F; text-transform: uppercase; letter-spacing: 0.5px;">
                Order Details
              </h2>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse: collapse; margin-bottom: 28px; background-color: #FAF6F0; border-radius: 12px; overflow: hidden; border: 1px solid #EFE6D8;">
                <tr>
                  <td style="padding: 10px 16px; width: 38%; font-size: 13px; font-weight: 600; color: #7A746E; border-bottom: 1px solid #EFE6D8;">Garment Style</td>
                  <td style="padding: 10px 16px; font-size: 14px; font-weight: 700; color: #1F1F1F; border-bottom: 1px solid #EFE6D8;">${escapeHtml(style)}</td>
                </tr>
                <tr>
                  <td style="padding: 10px 16px; font-size: 13px; font-weight: 600; color: #7A746E; border-bottom: 1px solid #EFE6D8;">Quantity Required</td>
                  <td style="padding: 10px 16px; font-size: 14px; font-weight: 700; color: #c2410c; border-bottom: 1px solid #EFE6D8;">${escapeHtml(quantity)} pcs</td>
                </tr>
                <tr>
                  <td style="padding: 10px 16px; font-size: 13px; font-weight: 600; color: #7A746E; border-bottom: 1px solid #EFE6D8;">Sizes Breakdown</td>
                  <td style="padding: 10px 16px; font-size: 14px; color: #1F1F1F; border-bottom: 1px solid #EFE6D8;">${escapeHtml(sizes) || '<em style="color:#A09890;">Not specified</em>'}</td>
                </tr>
                <tr>
                  <td style="padding: 10px 16px; font-size: 13px; font-weight: 600; color: #7A746E; border-bottom: 1px solid #EFE6D8;">Colours Selection</td>
                  <td style="padding: 10px 16px; font-size: 13px; color: #1F1F1F; border-bottom: 1px solid #EFE6D8;">
                    <div style="display: inline-block; margin-right: 14px;">
                      <span style="display: inline-block; width: 14px; height: 14px; border-radius: 3px; background-color: ${escapeHtml(colors.body || '#ffffff')}; border: 1px solid #D1C5B4; vertical-align: middle; margin-right: 4px;"></span>
                      Body: <strong>${escapeHtml(colors.body || '#ffffff')}</strong>
                    </div>
                    <div style="display: inline-block; margin-right: 14px;">
                      <span style="display: inline-block; width: 14px; height: 14px; border-radius: 3px; background-color: ${escapeHtml(colors.sleeves || '#ffffff')}; border: 1px solid #D1C5B4; vertical-align: middle; margin-right: 4px;"></span>
                      Sleeves: <strong>${escapeHtml(colors.sleeves || '#ffffff')}</strong>
                    </div>
                    <div style="display: inline-block;">
                      <span style="display: inline-block; width: 14px; height: 14px; border-radius: 3px; background-color: ${escapeHtml(colors.collar || '#ffffff')}; border: 1px solid #D1C5B4; vertical-align: middle; margin-right: 4px;"></span>
                      Collar: <strong>${escapeHtml(colors.collar || '#ffffff')}</strong>
                    </div>
                  </td>
                </tr>
                <tr>
                  <td style="padding: 10px 16px; font-size: 13px; font-weight: 600; color: #7A746E;">Additional Notes</td>
                  <td style="padding: 10px 16px; font-size: 14px; color: #1F1F1F; white-space: pre-wrap;">${escapeHtml(notes) || '<em style="color:#A09890;">None</em>'}</td>
                </tr>
              </table>

              <h2 style="margin: 0 0 12px 0; font-size: 16px; font-weight: 700; color: #1F1F1F; text-transform: uppercase; letter-spacing: 0.5px;">
                Customised Design Previews
              </h2>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse: collapse;">
                <tr>
                  <td width="50%" align="center" style="padding: 6px;">
                    <div style="border: 1px solid #E6D6BD; border-radius: 12px; overflow: hidden; background-color: #FFFFFF; padding: 6px;">
                      <img src="cid:front-design" alt="Front View" width="100%" style="display: block; max-width: 260px; height: auto; border-radius: 8px;" />
                      <div style="padding-top: 6px; font-size: 12px; font-weight: 700; color: #4A4540;">Front View</div>
                    </div>
                  </td>
                  <td width="50%" align="center" style="padding: 6px;">
                    <div style="border: 1px solid #E6D6BD; border-radius: 12px; overflow: hidden; background-color: #FFFFFF; padding: 6px;">
                      <img src="cid:back-design" alt="Back View" width="100%" style="display: block; max-width: 260px; height: auto; border-radius: 8px;" />
                      <div style="padding-top: 6px; font-size: 12px; font-weight: 700; color: #4A4540;">Back View</div>
                    </div>
                  </td>
                </tr>
                <tr>
                  <td width="50%" align="center" style="padding: 6px;">
                    <div style="border: 1px solid #E6D6BD; border-radius: 12px; overflow: hidden; background-color: #FFFFFF; padding: 6px;">
                      <img src="cid:left-design" alt="Left Sleeve" width="100%" style="display: block; max-width: 260px; height: auto; border-radius: 8px;" />
                      <div style="padding-top: 6px; font-size: 12px; font-weight: 700; color: #4A4540;">Left Sleeve</div>
                    </div>
                  </td>
                  <td width="50%" align="center" style="padding: 6px;">
                    <div style="border: 1px solid #E6D6BD; border-radius: 12px; overflow: hidden; background-color: #FFFFFF; padding: 6px;">
                      <img src="cid:right-design" alt="Right Sleeve" width="100%" style="display: block; max-width: 260px; height: auto; border-radius: 8px;" />
                      <div style="padding-top: 6px; font-size: 12px; font-weight: 700; color: #4A4540;">Right Sleeve</div>
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="background-color: #FAF6F0; padding: 18px 32px; border-top: 1px solid #EFE6D8; text-align: center;">
              <p style="margin: 0; font-size: 12px; color: #7A746E;">
                Sent automatically by MPSS Custom Studio • Reply directly to this email to contact the customer.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
        `;

        const transporter = nodemailer.createTransport({
          service: 'gmail',
          auth: {
            user: gmailUser,
            pass: gmailPass,
          },
        });

        const info = await transporter.sendMail({
          from: `"MPSS Custom Studio" <${gmailUser}>`,
          to: 'v3412045@gmail.com',
          replyTo: email,
          subject: `Custom T-shirt Enquiry – ${name}`,
          html: emailHtml,
          attachments,
        });

        emailSent = true;
        messageId = info.messageId;
        console.log('[ENQUIRY] Email delivered successfully to v3412045@gmail.com (MessageID:', messageId, ')');
      } catch (mailErr: any) {
        console.warn('[ENQUIRY] Email delivery notification pending or failed (can update credentials later):', mailErr?.message);
      }
    } else {
      console.log('[ENQUIRY] Email credentials not yet configured; enquiry saved to database and download unlocked (email will be updated later).');
    }

    // ── 6. Return Success Response ───────────────────────────────────────────
    return NextResponse.json({
      success: true,
      message: 'Your enquiry has been submitted successfully! Your customised T-shirt designs are ready.',
      inquiryId,
      emailSent,
      messageId,
    });
  } catch (err: any) {
    console.error('[ENQUIRY API EXCEPTION]', err);
    return NextResponse.json(
      {
        success: false,
        error: err.message || 'Failed to submit enquiry and send email. Please check server configuration.',
      },
      { status: 500 }
    );
  }
}

