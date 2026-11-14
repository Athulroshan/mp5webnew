import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { sendResendEmail, buildTshirtEnquiryEmailHtml, EmailAttachment } from '@/lib/resend';

// Simple in-memory debounce tracking to prevent duplicate rapid submissions (within 15s)
const recentSubmissions = new Map<string, number>();

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim() : '';
    const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
    const requirements = typeof body.requirements === 'string' ? body.requirements.trim() : '';
    const designSummary = body.designSummary || {};
    const previews = body.previews || {};

    // ── 1. Validation ──────────────────────────────────────────────────────────
    if (!name || name.length < 2) {
      return NextResponse.json(
        { success: false, error: 'Please enter your full name (at least 2 characters).' },
        { status: 400 }
      );
    }

    if (!email) {
      return NextResponse.json(
        { success: false, error: 'Please enter your email address.' },
        { status: 400 }
      );
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return NextResponse.json(
        { success: false, error: 'Please enter a valid email address.' },
        { status: 400 }
      );
    }

    if (!phone || phone.replace(/\D/g, '').length < 7) {
      return NextResponse.json(
        { success: false, error: 'Please enter a valid mobile number (at least 7 digits).' },
        { status: 400 }
      );
    }

    // ── 2. Duplicate Submission Prevention ─────────────────────────────────────
    const duplicateKey = `${email.toLowerCase()}:${phone.replace(/\D/g, '')}`;
    const now = Date.now();
    const lastTime = recentSubmissions.get(duplicateKey);
    if (lastTime && now - lastTime < 15000) {
      return NextResponse.json(
        { success: false, error: 'A submission was recently received. Please wait a few seconds before trying again.' },
        { status: 429 }
      );
    }
    recentSubmissions.set(duplicateKey, now);

    // Clean up old keys older than 5 minutes
    if (recentSubmissions.size > 200) {
      for (const [k, t] of recentSubmissions.entries()) {
        if (now - t > 300000) recentSubmissions.delete(k);
      }
    }

    // ── 3. Format Enquiry Details for Database & Email ──────────────────────────
    const garmentName =
      designSummary.garmentName ||
      (designSummary.garment === 'polo' ? 'Polo T-Shirt' : 'Round Neck T-Shirt');
    const size = designSummary.size || 'M';
    const colors = designSummary.colors || { body: '#ffffff', sleeves: '#ffffff', collar: '#ffffff' };
    const colorsNames = designSummary.colorsNames || { body: 'White', sleeves: 'White', collar: 'White' };
    const itemsSummary = Array.isArray(designSummary.itemsSummary) ? designSummary.itemsSummary : [];
    const placedItemsCount = Number(designSummary.placedItemsCount) || itemsSummary.length || 0;
    const price = Number(designSummary.price) || (designSummary.garment === 'polo' ? 949 : 799);
    const notes = typeof designSummary.notes === 'string' ? designSummary.notes.trim() : '';

    const formattedDate = new Intl.DateTimeFormat('en-IN', {
      dateStyle: 'full',
      timeStyle: 'medium',
      timeZone: 'Asia/Kolkata',
    }).format(new Date());

    const messageContent = [
      `CUSTOM T-SHIRT DESIGN ENQUIRY`,
      `==============================`,
      `Customer Name: ${name}`,
      `Email: ${email}`,
      `Phone: ${phone}`,
      `Date/Time: ${formattedDate} (IST)`,
      requirements ? `Additional Requirements:\n${requirements}\n` : '',
      `DESIGN SPECIFICATION:`,
      `- Garment: ${garmentName} (Size ${size})`,
      `- Base Price: ₹${price} / pc`,
      `- Body Color: ${colorsNames.body} (${colors.body})`,
      `- Sleeves Color: ${colorsNames.sleeves} (${colors.sleeves})`,
      `- Collar Color: ${colorsNames.collar} (${colors.collar})`,
      `- Custom Artworks & Texts (${placedItemsCount}):`,
      itemsSummary.length > 0 ? itemsSummary.map((s: string) => `  * ${s}`).join('\n') : '  * None',
      notes ? `- Customer Notes: ${notes}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    // ── 4. Save to Database (Prisma ContactInquiry) ─────────────────────────────
    let savedInquiry: any = null;
    try {
      savedInquiry = await prisma.contactInquiry.create({
        data: {
          name,
          email,
          phone,
          service: 'Custom T-Shirt Studio',
          message: messageContent,
          status: 'new',
        },
      });
    } catch (dbErr: any) {
      console.warn('[ENQUIRY ROUTE] Prisma database write warning:', dbErr?.message);
    }

    // ── 5. Prepare Attachments for Email ───────────────────────────────────────
    const attachments: EmailAttachment[] = [];

    if (previews.front) {
      attachments.push({
        filename: `${name.replace(/[^a-zA-Z0-9]/g, '_')}_front.png`,
        content: previews.front,
      });
    }
    if (previews.back) {
      attachments.push({
        filename: `${name.replace(/[^a-zA-Z0-9]/g, '_')}_back.png`,
        content: previews.back,
      });
    }
    if (previews.lsleeve) {
      attachments.push({
        filename: `${name.replace(/[^a-zA-Z0-9]/g, '_')}_left_sleeve.png`,
        content: previews.lsleeve,
      });
    }
    if (previews.rsleeve) {
      attachments.push({
        filename: `${name.replace(/[^a-zA-Z0-9]/g, '_')}_right_sleeve.png`,
        content: previews.rsleeve,
      });
    }
    if (previews.composite) {
      attachments.push({
        filename: `${name.replace(/[^a-zA-Z0-9]/g, '_')}_4_sides_composite.png`,
        content: previews.composite,
      });
    }

    // ── 6. Send Email via Resend ───────────────────────────────────────────────
    const emailHtml = buildTshirtEnquiryEmailHtml({
      customerName: name,
      customerEmail: email,
      customerPhone: phone,
      requirements,
      enquiryDate: formattedDate,
      garmentName,
      size,
      colors,
      colorsNames,
      placedItemsCount,
      itemsSummary,
      notes,
      price,
    });

    const emailSubject = `New Custom T-shirt Design Enquiry – ${name}`;
    const recipients = ['v3412045@gmail.com'];

    const emailResult = await sendResendEmail({
      to: recipients,
      subject: emailSubject,
      html: emailHtml,
      text: messageContent,
      replyTo: email,
      attachments,
    });

    if (!emailResult.success) {
      console.error('[ENQUIRY SUBMISSION FAILED] Email service rejected transmission:', emailResult.error);
      return NextResponse.json(
        {
          success: false,
          error:
            emailResult.error ||
            'Email delivery service failed to accept the enquiry. Please try again or contact us directly.',
        },
        { status: 500 }
      );
    }

    // ── 7. Return Verified Authorization for Client-Side High-Res Downloads ───
    const downloadAuthToken = Buffer.from(
      JSON.stringify({
        enquiryId: savedInquiry?.id || `enq_${Date.now()}`,
        email,
        timestamp: Date.now(),
        verified: true,
      })
    ).toString('base64');

    return NextResponse.json({
      success: true,
      message: 'Your enquiry has been submitted successfully! Your customised T-shirt designs are ready to download.',
      enquiryId: savedInquiry?.id || null,
      emailId: emailResult.id,
      downloadAuthToken,
    });
  } catch (error: any) {
    console.error('[ENQUIRY ROUTE ERROR]', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Internal server error while processing enquiry.' },
      { status: 500 }
    );
  }
}

