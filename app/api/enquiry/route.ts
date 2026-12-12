import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import {
  saveEnquiryImageFile,
  StoredEnquiryFile,
  parseAndValidateImageDataUrl,
} from '@/lib/enquiry-storage';
import {
  validateStructuredSizePayload,
  formatStructuredSizesSummary,
} from '@/lib/sizing';

export const dynamic = 'force-dynamic';

// In-memory burst rate limiting
const rateLimitMap = new Map<string, { count: number; lastTime: number }>();

function isRateLimited(identifier: string): boolean {
  const now = Date.now();
  const entry = rateLimitMap.get(identifier);

  if (rateLimitMap.size > 500) {
    for (const [k, v] of rateLimitMap.entries()) {
      if (now - v.lastTime > 600000) rateLimitMap.delete(k);
    }
  }

  if (!entry) {
    rateLimitMap.set(identifier, { count: 1, lastTime: now });
    return false;
  }

  if (now - entry.lastTime < 4000) {
    return true;
  }

  if (now - entry.lastTime < 60000) {
    if (entry.count >= 6) return true;
    entry.count += 1;
    entry.lastTime = now;
    return false;
  }

  rateLimitMap.set(identifier, { count: 1, lastTime: now });
  return false;
}

function sanitizeText(value: unknown, maxLength = 500): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLength);
}

function sanitizeHexColor(value: unknown, fallback = '#ffffff'): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  return /^#[0-9a-fA-F]{3,8}$/.test(trimmed) ? trimmed : fallback;
}

function generateEnquiryNumber(): string {
  const now = new Date();
  const datePart = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
    .format(now)
    .replace(/-/g, '');
  const rand = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `ENQ-${datePart}-${rand}`;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    // 1. Spam / honeypot / automated timing checks
    if (body.hp || body.honeypot || body.company_fax) {
      return NextResponse.json({
        success: true,
        message: 'Enquiry received successfully.',
      });
    }

    if (typeof body.formOpenedAt === 'number' && body.formOpenedAt > 0) {
      const elapsedMs = Date.now() - body.formOpenedAt;
      if (elapsedMs >= 0 && elapsedMs < 1000) {
        return NextResponse.json(
          { success: false, error: 'Automated submission detected. Please try again normally.' },
          { status: 400 }
        );
      }
    }

    // 2. Sanitize & validate required fields
    const fullName = sanitizeText(body.name ?? body.fullName, 120);
    const email = sanitizeText(body.email, 160);
    const phone = sanitizeText(body.phone, 40);
    const organisation = sanitizeText(body.organization ?? body.organisation, 160);
    let orderQuantity = sanitizeText(
      body.quantity ?? body.orderQuantity ?? (body.quantity !== undefined ? String(body.quantity) : ''),
      60
    );
    let sizesBreakdown = sanitizeText(body.sizes ?? body.sizesBreakdown, 200);
    let sizeSystem = '';
    let sizeQuantitiesPayload: Record<string, any> = {};

    if (body.sizeSystem !== undefined || body.sizeQuantities !== undefined) {
      try {
        const structured = validateStructuredSizePayload(
          body.sizeSystem,
          body.sizeQuantities
        );
        if (structured.totalQuantity <= 0) {
          return NextResponse.json(
            { success: false, error: 'Please specify quantity (1–100) for at least one size.' },
            { status: 400 }
          );
        }
        sizeSystem = structured.sizeSystem;
        sizeQuantitiesPayload = {
          system: structured.sizeSystem,
          systemLabel: structured.sizeSystemLabel,
          quantities: structured.quantities,
          totalQuantity: structured.totalQuantity,
        };
        orderQuantity = `${structured.totalQuantity} pcs`;
        sizesBreakdown = formatStructuredSizesSummary(
          structured.sizeSystem,
          structured.quantities
        );
      } catch (sizeErr: any) {
        return NextResponse.json(
          { success: false, error: sizeErr?.message || 'Invalid size breakdown values.' },
          { status: 400 }
        );
      }
    }

    const additionalNotes = sanitizeText(body.notes ?? body.additionalNotes, 1500);

    const rawSubmissionId = sanitizeText(body.submissionId, 100);
    const submissionId =
      rawSubmissionId || `sub_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;

    if (!fullName || fullName.length < 2) {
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

    if (!orderQuantity) {
      return NextResponse.json(
        { success: false, error: 'Order quantity is required.' },
        { status: 400 }
      );
    }

    // 3. Idempotency check against database (prevent duplicate rows and duplicate emails)
    const existingBySubId = await prisma.customEnquiry.findUnique({
      where: { submissionId },
    });

    if (existingBySubId) {
      return NextResponse.json(
        {
          success: false,
          duplicate: true,
          enquiryId: existingBySubId.id,
          enquiryNumber: existingBySubId.enquiryNumber,
          error: `This enquiry was already submitted (Ref: ${existingBySubId.enquiryNumber}).`,
        },
        { status: 409, headers: { 'Cache-Control': 'private, no-store, max-age=0' } }
      );
    }

    // 4. Rate limit check for new submissions
    if (isRateLimited(email.toLowerCase())) {
      return NextResponse.json(
        {
          success: false,
          error: 'Too many requests received in a short period. Please wait a few seconds and try again.',
        },
        { status: 429 }
      );
    }

    // 5. Extract & validate design configuration, product metadata, and image data URLs
    const style = sanitizeText(body.style, 60) || 'Round neck';
    const isPolo = style.toLowerCase().includes('polo');
    const productDetails = {
      category: sanitizeText(body.productDetails?.category, 80) || 'Custom Apparel T-Shirt',
      style: isPolo ? 'Polo T-Shirt' : 'Round Neck T-Shirt',
      material:
        sanitizeText(body.productDetails?.material, 120) ||
        (isPolo ? '100% Cotton Pique (220 GSM)' : '100% Combed Cotton (180 GSM)'),
    };

    const colors = {
      body: sanitizeHexColor(body.colors?.body),
      sleeves: sanitizeHexColor(body.colors?.sleeves),
      collar: sanitizeHexColor(body.colors?.collar),
    };

    const colorsNames = {
      body: sanitizeText(body.colorsNames?.body, 60),
      sleeves: sanitizeText(body.colorsNames?.sleeves, 60),
      collar: sanitizeText(body.colorsNames?.collar, 60),
    };

    const customisationSummary = sanitizeText(body.designSummary, 600);
    const placedElements = Array.isArray(body.placedElements)
      ? body.placedElements.slice(0, 30).map((el: any) => ({
          view: sanitizeText(el?.view, 30),
          type: sanitizeText(el?.type, 20),
          text: sanitizeText(
            typeof el?.text === 'string' ? el.text.replace(/\r\n?/g, '\n') : el?.text,
            300
          ),
          font: sanitizeText(el?.font, 60),
          color: sanitizeHexColor(el?.color, '#1F1F1F'),
        }))
      : [];

    const rawDesigns = body.designs && typeof body.designs === 'object' ? body.designs : {};
    const sideSpecs: Array<{ key: 'front' | 'back' | 'left' | 'right'; label: string }> = [
      { key: 'front', label: 'Front View' },
      { key: 'back', label: 'Back View' },
      { key: 'left', label: 'Left Sleeve' },
      { key: 'right', label: 'Right Sleeve' },
    ];

    // Pre-validate all generated sample images & reference images before touching storage/DB
    const validatedSamples: Array<{ key: string; label: string; dataUrl: string }> = [];
    const rawReferences: Array<{ label: string; dataUrl: string }> = [];
    try {
      for (const s of sideSpecs) {
        const val = rawDesigns[s.key];
        if (typeof val === 'string' && val.trim()) {
          parseAndValidateImageDataUrl(val); // throws descriptive error on invalid type/size/blob URL
          validatedSamples.push({ key: s.key, label: s.label, dataUrl: val });
        }
      }

      if (Array.isArray(body.referenceImages)) {
        body.referenceImages.slice(0, 10).forEach((refItem: any, idx: number) => {
          const dataUrl = typeof refItem === 'string' ? refItem : refItem?.dataUrl;
          const label = sanitizeText(
            typeof refItem === 'object' ? refItem?.label : '',
            80
          ) || `Reference Image ${idx + 1}`;
          if (typeof dataUrl === 'string' && dataUrl.trim()) {
            parseAndValidateImageDataUrl(dataUrl);
            rawReferences.push({ label, dataUrl });
          }
        });
      }
    } catch (imgErr: any) {
      return NextResponse.json(
        { success: false, error: imgErr?.message || 'Invalid uploaded image format.' },
        { status: 400 }
      );
    }

    // 6. Generate Enquiry ID & upload all images to persistent private storage
    const enquiryId = `enq_${crypto.randomBytes(10).toString('hex')}`;
    const enquiryNumber = generateEnquiryNumber();

    const storedSamples: StoredEnquiryFile[] = [];
    const storedReferences: StoredEnquiryFile[] = [];

    for (const sample of validatedSamples) {
      const saved = await saveEnquiryImageFile({
        enquiryId,
        kind: 'sample',
        label: sample.label,
        side: sample.key,
        dataUrl: sample.dataUrl,
      });
      storedSamples.push(saved);
    }

    for (let i = 0; i < rawReferences.length; i++) {
      const refItem = rawReferences[i];
      const saved = await saveEnquiryImageFile({
        enquiryId,
        kind: 'reference',
        label: refItem.label,
        side: `ref_${i + 1}`,
        dataUrl: refItem.dataUrl,
      });
      storedReferences.push(saved);
    }

    // 7. Create persistent database record (Admin-only collection; zero emails dispatched)
    const createdEnquiry = await prisma.customEnquiry.create({
      data: {
        id: enquiryId,
        enquiryNumber,
        submissionId,
        fullName,
        email,
        phone,
        organisation,
        orderQuantity,
        sizesBreakdown,
        sizeSystem,
        sizeQuantities: sizeQuantitiesPayload,
        additionalNotes,
        internalNotes: '',
        productDetails,
        designConfiguration: {
          colors,
          colorsNames,
          customisationSummary,
          placedElements,
        },
        generatedSampleUrls: storedSamples as any,
        referenceImageUrls: storedReferences as any,
        enquiryStatus: 'New',
      },
    });

    return NextResponse.json(
      {
        success: true,
        savedToDatabase: true,
        enquiryId: createdEnquiry.id,
        enquiryNumber: createdEnquiry.enquiryNumber,
        createdAt: createdEnquiry.createdAt,
        message: 'Enquiry Received!',
      },
      { headers: { 'Cache-Control': 'private, no-store, max-age=0' } }
    );
  } catch (err: any) {
    console.error('[ENQUIRY API EXCEPTION]', err);
    return NextResponse.json(
      {
        success: false,
        error: err?.message || 'Failed to submit enquiry. Please check server configuration.',
      },
      { status: 500 }
    );
  }
}
