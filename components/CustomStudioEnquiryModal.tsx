'use client';

import React, { useState, useRef, useEffect } from 'react';
import {
  X,
  User,
  Mail,
  Phone,
  Building2,
  Layers,
  FileText,
  Download,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Sparkles,
  Upload,
} from 'lucide-react';
import { cleanExport, watermark } from '@/lib/watermark';
import {
  SIZE_SYSTEM_CONFIG,
  SizeSystem,
  MAX_SIZE_QTY,
  createEmptySizeMap,
  clampSizeQuantity,
  calculateSizeTotal,
  formatStructuredSizesSummary,
} from '@/lib/sizing';

export interface EnquiryFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  style: 'Round neck' | 'Polo';
  colors: { body: string; sleeves: string; collar: string };
  colorsNames?: { body: string; sleeves: string; collar: string };
  designSummary?: string;
  productDetails?: {
    category: string;
    style: string;
    material: string;
  };
  placedElements?: Array<{
    view: string;
    type: string;
    text?: string;
    font?: string;
    color?: string;
  }>;
  studioReferenceImages?: Array<{
    label: string;
    dataUrl: string;
  }>;
  /**
   * Existing studio render function returning clean raw data URLs for the 4 views
   */
  onRenderRawSides: () => Promise<{
    front: string;
    back: string;
    left: string;
    right: string;
  }>;
}

export default function CustomStudioEnquiryModal({
  isOpen,
  onClose,
  style,
  colors,
  colorsNames,
  designSummary = '',
  productDetails,
  placedElements = [],
  studioReferenceImages = [],
  onRenderRawSides,
}: EnquiryFormModalProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [organization, setOrganization] = useState('');
  const [activeSizeSystem, setActiveSizeSystem] = useState<SizeSystem>('standard');
  const [standardQuantities, setStandardQuantities] = useState<Record<string, number>>(
    () => createEmptySizeMap('standard')
  );
  const [inchQuantities, setInchQuantities] = useState<Record<string, number>>(
    () => createEmptySizeMap('inch')
  );
  const [notes, setNotes] = useState('');
  const [modalRefFiles, setModalRefFiles] = useState<Array<{ label: string; dataUrl: string }>>([]);
  const [honeypot, setHoneypot] = useState(''); // Anti-bot honeypot

  const [loading, setLoading] = useState(false);
  const [downloadingPreview, setDownloadingPreview] = useState(false);
  const [previewNotice, setPreviewNotice] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [enquiryRef, setEnquiryRef] = useState<string | null>(null);
  const [cleanDownloads, setCleanDownloads] = useState<Array<{ url: string; name: string }>>([]);

  const isSubmittingRef = useRef(false);
  const formOpenedAtRef = useRef<number>(Date.now());
  const submissionIdRef = useRef<string>('');

  useEffect(() => {
    if (isOpen) {
      formOpenedAtRef.current = Date.now();
      setError(null);
      setPreviewNotice(null);
      setSuccess(false);
      setEnquiryRef(null);
      setCleanDownloads([]);
      submissionIdRef.current =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? `sub_${crypto.randomUUID()}`
          : `sub_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const activeQuantities =
    activeSizeSystem === 'standard' ? standardQuantities : inchQuantities;
  const calculatedTotalQuantity = calculateSizeTotal(activeSizeSystem, activeQuantities);

  const updateSizeQty = (size: string, rawVal: unknown) => {
    const clamped = clampSizeQuantity(rawVal);
    if (activeSizeSystem === 'standard') {
      setStandardQuantities((prev) => ({ ...prev, [size]: clamped }));
    } else {
      setInchQuantities((prev) => ({ ...prev, [size]: clamped }));
    }
  };

  const triggerDownload = (dataUrl: string, filename: string) => {
    try {
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch (err) {
      console.warn('Download trigger warning:', err);
    }
  };

  const handleDownloadWithoutData = async () => {
    if (isSubmittingRef.current || loading || downloadingPreview) return;
    setError(null);
    setPreviewNotice(null);
    setDownloadingPreview(true);
    setStatusMessage('Applying MPSS watermark to your 4 free preview views...');

    try {
      // 1. Render all 4 views (Front, Back, Left, Right) from existing studio state
      const rawSides = await onRenderRawSides();

      // 2. Apply lower-resolution MPSS pixel watermark across garment & surrounding area (no Supabase call)
      const [frontWm, backWm, leftWm, rightWm] = await Promise.all([
        watermark(rawSides.front, 800),
        watermark(rawSides.back, 800),
        watermark(rawSides.left, 800),
        watermark(rawSides.right, 800),
      ]);

      const previewFiles = [
        { url: frontWm, name: 'tshirt-front-preview.jpg' },
        { url: backWm, name: 'tshirt-back-preview.jpg' },
        { url: leftWm, name: 'tshirt-left-preview.jpg' },
        { url: rightWm, name: 'tshirt-right-preview.jpg' },
      ];

      previewFiles.forEach((file, idx) => {
        setTimeout(() => {
          triggerDownload(file.url, file.name);
        }, idx * 250);
      });

      setPreviewNotice(
        'Downloaded 4 lower-resolution preview images with the MPSS watermark (no enquiry submitted).'
      );
    } catch (err: any) {
      console.error('Free preview download error:', err);
      setError(err?.message || 'Failed to generate watermarked preview downloads.');
    } finally {
      setDownloadingPreview(false);
      setStatusMessage('');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingRef.current || loading || downloadingPreview || success) return;
    setError(null);
    setPreviewNotice(null);

    // ── Client-side Validation ────────────────────────────────────────────────
    const cleanName = name.trim();
    if (!cleanName || cleanName.length < 2) {
      setError('Please enter your full name (at least 2 characters).');
      return;
    }

    const cleanEmail = email.trim();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!cleanEmail || !emailRegex.test(cleanEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    const cleanPhone = phone.trim();
    const digitsOnly = cleanPhone.replace(/\D/g, '');
    if (!cleanPhone || digitsOnly.length < 7) {
      setError('Please enter a valid mobile number (at least 7 digits).');
      return;
    }

    if (calculatedTotalQuantity <= 0) {
      setError('Please enter a quantity (1–100) for at least one size.');
      return;
    }

    const cleanQuantity = `${calculatedTotalQuantity} pcs`;
    const structuredSizesSummary = formatStructuredSizesSummary(
      activeSizeSystem,
      activeQuantities
    );

    isSubmittingRef.current = true;
    setLoading(true);
    setStatusMessage('Rendering high-resolution design views...');

    try {
      // 1. Render raw clean 4 sides with existing studio renderer (zero watermark)
      const rawSides = await onRenderRawSides();

      setStatusMessage('Preparing clean high-resolution design files...');

      // 2. Encode clean high-res unwatermarked JPEGs for compact persistent storage
      const [frontClean, backClean, leftClean, rightClean] = await Promise.all([
        cleanExport(rawSides.front, 1200),
        cleanExport(rawSides.back, 1200),
        cleanExport(rawSides.left, 1200),
        cleanExport(rawSides.right, 1200),
      ]);

      setStatusMessage('Saving your enquiry and uploading design previews...');

      const combinedReferences = [...studioReferenceImages, ...modalRefFiles].slice(0, 8);

      // 3. POST JSON to /api/enquiry (server validates, stores files & DB record, sends email)
      const response = await fetch('/api/enquiry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({
          submissionId: submissionIdRef.current,
          formOpenedAt: formOpenedAtRef.current,
          name: cleanName,
          email: cleanEmail,
          phone: cleanPhone,
          organization: organization.trim(),
          quantity: cleanQuantity,
          sizes: structuredSizesSummary,
          sizeSystem: activeSizeSystem,
          sizeQuantities: activeQuantities,
          notes: notes.trim(),
          style,
          productDetails,
          colors: {
            body: colors.body,
            sleeves: colors.sleeves,
            collar: colors.collar,
          },
          colorsNames: colorsNames || {},
          designSummary,
          placedElements,
          referenceImages: combinedReferences,
          designs: {
            front: frontClean,
            back: backClean,
            left: leftClean,
            right: rightClean,
          },
          hp: honeypot, // Honeypot field
        }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok || (!data.success && !data.savedToDatabase)) {
        throw new Error(data.error || 'Failed to submit enquiry. Please try again.');
      }

      // 4. Confirmed database persistence: display confirmation & download clean watermark-free designs
      setEnquiryRef(data.enquiryNumber || data.enquiryId || null);
      setStatusMessage('Downloading your clean high-resolution designs...');

      const downloads = [
        { url: rawSides.front, name: 'tshirt-front.png' },
        { url: rawSides.back, name: 'tshirt-back.png' },
        { url: rawSides.left, name: 'tshirt-left.png' },
        { url: rawSides.right, name: 'tshirt-right.png' },
      ];

      setCleanDownloads(downloads);
      setSuccess(true);

      downloads.forEach((file, idx) => {
        setTimeout(() => {
          triggerDownload(file.url, file.name);
        }, idx * 280);
      });
    } catch (err: any) {
      console.error('Enquiry submission error:', err);
      setError(err.message || 'Something went wrong while submitting your enquiry.');
    } finally {
      isSubmittingRef.current = false;
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div
        className="w-full max-w-xl bg-[#FFFDF9] border border-[#E6D6BD] rounded-[28px] shadow-2xl overflow-hidden flex flex-col max-h-[92vh] animate-in zoom-in-95 duration-200"
        role="dialog"
        aria-modal="true"
        aria-labelledby="enquiry-modal-title"
      >
        {/* Modal Header */}
        <div className="relative px-6 py-5 bg-gradient-to-b from-[#F7EFE3] to-[#FFFDF9] border-b border-[#E6D6BD] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#C8452A]/10 border border-[#C8452A]/20 flex items-center justify-center text-[#C8452A]">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 id="enquiry-modal-title" className="text-lg sm:text-xl font-extrabold text-[#1F1F1F]">
                Download Custom Design
              </h2>
              <p className="text-xs text-[#7A746E]">
                Download watermarked previews instantly, or submit your enquiry for clean high-resolution designs
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading || downloadingPreview}
            aria-label="Close modal"
            className="w-9 h-9 rounded-full bg-white/80 hover:bg-white border border-[#E6D6BD] flex items-center justify-center text-[#7A746E] hover:text-[#1F1F1F] transition-colors disabled:opacity-50 cursor-pointer shadow-2xs"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Scrollable Body */}
        <div className="overflow-y-auto px-6 py-5 space-y-4 text-[#1F1F1F] text-sm">
          {/* Quick Design Specs Capsule */}
          <div className="p-3.5 bg-[#FAF6F0] border border-[#E6D6BD] rounded-2xl flex flex-wrap items-center justify-between gap-2.5 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-[#C8452A] px-2.5 py-1 rounded-full bg-white border border-[#E6D6BD]">
                {style}
              </span>
              <span className="text-[#7A746E]">
                Body: <strong className="text-[#1F1F1F]">{colorsNames?.body || colors.body}</strong>
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-[#7A746E]">
              <span>Colors:</span>
              <span
                className="w-3.5 h-3.5 rounded-full border border-black/20"
                style={{ backgroundColor: colors.body }}
                title="Body Color"
              />
              <span
                className="w-3.5 h-3.5 rounded-full border border-black/20"
                style={{ backgroundColor: colors.sleeves }}
                title="Sleeves Color"
              />
              <span
                className="w-3.5 h-3.5 rounded-full border border-black/20"
                style={{ backgroundColor: colors.collar }}
                title="Collar Color"
              />
            </div>
          </div>

          {/* Success State */}
          {success ? (
            <div className="py-6 px-5 text-center space-y-3.5 bg-[#F0FDF4] border border-[#BBF7D0] rounded-2xl animate-in fade-in duration-300">
              <div className="w-12 h-12 mx-auto rounded-full bg-emerald-100 flex items-center justify-center text-emerald-600">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <h3 className="text-lg font-extrabold text-emerald-950">Enquiry Received!</h3>
              {enquiryRef && (
                <p className="text-xs font-bold text-emerald-900 bg-emerald-100/90 inline-block px-3.5 py-1 rounded-full border border-emerald-200">
                  Reference Number: <span className="font-mono">{enquiryRef}</span>
                </p>
              )}
              <div className="text-xs sm:text-[13px] text-emerald-900/90 max-w-md mx-auto space-y-2 leading-relaxed">
                <p className="font-semibold">Thank you for choosing us!</p>
                <p>
                  We have successfully received your custom design enquiry and all the details
                  you&apos;ve submitted.
                </p>
                <p>
                  Our team will review your requirements and get in touch with you shortly to
                  discuss the next steps.
                </p>
                <p className="font-semibold">We look forward to working with you!</p>
              </div>
              <p className="text-[11px] text-emerald-700">
                Your 4 clean high-resolution designs (Front, Back, Left, Right) are downloading automatically.
              </p>
              <div className="pt-2 flex flex-wrap items-center justify-center gap-2.5">
                {cleanDownloads.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      cleanDownloads.forEach((file, idx) => {
                        setTimeout(() => triggerDownload(file.url, file.name), idx * 220);
                      });
                    }}
                    className="px-5 py-2.5 rounded-full bg-white border border-emerald-300 text-emerald-900 font-bold text-xs hover:bg-emerald-50 transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Clean Designs Again</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="px-6 py-2.5 rounded-full bg-[#C8452A] text-white font-bold text-xs hover:bg-[#B03820] transition-colors cursor-pointer shadow-xs"
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3.5">
              {/* Preview Notice */}
              {previewNotice && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-start gap-2.5 text-xs text-emerald-900">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{previewNotice}</span>
                </div>
              )}

              {/* Error Alert */}
              {error && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-xl flex items-start gap-2.5 text-xs text-red-800">
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold">Error: </span>
                    {error}
                  </div>
                </div>
              )}

              {/* Honeypot field (hidden from screen reader & users) */}
              <div style={{ display: 'none' }} aria-hidden="true">
                <label htmlFor="enquiry-hp">Leave this empty</label>
                <input
                  id="enquiry-hp"
                  type="text"
                  name="hp"
                  value={honeypot}
                  onChange={(e) => setHoneypot(e.target.value)}
                  tabIndex={-1}
                  autoComplete="off"
                />
              </div>

              {/* Full Name & Email */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#4A4540] mb-1">
                    Full Name <span className="text-[#C8452A]">*</span>
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#A09890]" />
                    <input
                      type="text"
                      required
                      placeholder="Enter your full name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      disabled={loading}
                      className="w-full pl-9 pr-3 py-2 bg-white border border-[#E6D6BD] rounded-xl text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#C8452A]/20 focus:border-[#C8452A] transition-all disabled:opacity-60"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#4A4540] mb-1">
                    Email Address <span className="text-[#C8452A]">*</span>
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#A09890]" />
                    <input
                      type="email"
                      required
                      placeholder="Enter your email address"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      disabled={loading}
                      className="w-full pl-9 pr-3 py-2 bg-white border border-[#E6D6BD] rounded-xl text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#C8452A]/20 focus:border-[#C8452A] transition-all disabled:opacity-60"
                    />
                  </div>
                </div>
              </div>

              {/* Phone & Organisation */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#4A4540] mb-1">
                    Phone / Mobile <span className="text-[#C8452A]">*</span>
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#A09890]" />
                    <input
                      type="tel"
                      required
                      placeholder="Enter your phone number"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      disabled={loading}
                      className="w-full pl-9 pr-3 py-2 bg-white border border-[#E6D6BD] rounded-xl text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#C8452A]/20 focus:border-[#C8452A] transition-all disabled:opacity-60"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#4A4540] mb-1">
                    Organisation / School <span className="text-[#A09890] font-normal">(optional)</span>
                  </label>
                  <div className="relative">
                    <Building2 className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#A09890]" />
                    <input
                      type="text"
                      placeholder="Company, school or club name"
                      value={organization}
                      onChange={(e) => setOrganization(e.target.value)}
                      disabled={loading}
                      className="w-full pl-9 pr-3 py-2 bg-white border border-[#E6D6BD] rounded-xl text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#C8452A]/20 focus:border-[#C8452A] transition-all disabled:opacity-60"
                    />
                  </div>
                </div>
              </div>

              {/* ── Size System Switch & Structured Quantity Breakdown ───────── */}
              <div className="p-3.5 sm:p-4 bg-[#FAF6F0] border border-[#E6D6BD] rounded-2xl space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <label className="block text-xs font-bold text-[#1F1F1F]">
                      Sizes Breakdown <span className="text-[#C8452A]">*</span>
                    </label>
                    <p className="text-[11px] text-[#7A746E]">
                      Select one sizing system and enter quantities (0–{MAX_SIZE_QTY} per size).
                    </p>
                  </div>
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-[#E6D6BD] text-xs font-extrabold text-[#1F1F1F] self-start sm:self-auto">
                    <Layers className="w-3.5 h-3.5 text-[#C8452A]" />
                    <span>Total: {calculatedTotalQuantity} pcs</span>
                  </div>
                </div>

                {/* Segmented Toggle Switch */}
                <div
                  role="tablist"
                  aria-label="Sizing System"
                  className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#EFE6D8] border border-[#DFCBB2]"
                >
                  {(['standard', 'inch'] as SizeSystem[]).map((sys) => {
                    const isSelected = activeSizeSystem === sys;
                    return (
                      <button
                        key={sys}
                        type="button"
                        role="tab"
                        aria-selected={isSelected}
                        disabled={loading || downloadingPreview}
                        onClick={() => setActiveSizeSystem(sys)}
                        className={`py-2 px-2.5 rounded-lg text-[11px] sm:text-xs font-bold transition-all cursor-pointer disabled:opacity-60 ${
                          isSelected
                            ? 'bg-[#C8452A] text-white shadow-xs'
                            : 'text-[#4A4540] hover:text-[#1F1F1F] hover:bg-white/60'
                        }`}
                      >
                        {SIZE_SYSTEM_CONFIG[sys].label}
                      </button>
                    );
                  })}
                </div>

                {/* Single Active Sizing Table (Mobile-Friendly) */}
                <div className="bg-white border border-[#E6D6BD] rounded-xl overflow-hidden">
                  <div className="grid grid-cols-2 px-3.5 py-2 bg-[#F7EFE3]/70 border-b border-[#EFE6D8] text-[11px] font-extrabold uppercase tracking-wider text-[#7A746E]">
                    <span>Size</span>
                    <span className="text-right pr-2">Quantity</span>
                  </div>
                  <div className="divide-y divide-[#F3EAE0]">
                    {SIZE_SYSTEM_CONFIG[activeSizeSystem].sizes.map((size) => {
                      const val = activeQuantities[size] ?? 0;
                      return (
                        <div
                          key={`${activeSizeSystem}-${size}`}
                          className="grid grid-cols-2 items-center px-3.5 py-2"
                        >
                          <span className="text-xs sm:text-sm font-bold text-[#1F1F1F]">
                            {size}
                          </span>
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              disabled={loading || downloadingPreview || val <= 0}
                              onClick={() => updateSizeQty(size, val - 1)}
                              aria-label={`Decrease ${size} quantity`}
                              className="w-7 h-7 rounded-lg border border-[#E6D6BD] bg-[#FAF6F0] hover:border-[#C8452A] text-xs font-bold text-[#1F1F1F] flex items-center justify-center disabled:opacity-40 cursor-pointer"
                            >
                              -
                            </button>
                            <input
                              type="number"
                              inputMode="numeric"
                              min={0}
                              max={MAX_SIZE_QTY}
                              aria-label={`Quantity for size ${size}`}
                              disabled={loading || downloadingPreview}
                              value={val}
                              onChange={(e) => updateSizeQty(size, e.target.value)}
                              className="w-14 h-8 text-center rounded-lg border border-[#E6D6BD] bg-white text-xs sm:text-sm font-bold text-[#1F1F1F] focus:outline-none focus:ring-2 focus:ring-[#C8452A]/20 focus:border-[#C8452A]"
                            />
                            <button
                              type="button"
                              disabled={loading || downloadingPreview || val >= MAX_SIZE_QTY}
                              onClick={() => updateSizeQty(size, val + 1)}
                              aria-label={`Increase ${size} quantity`}
                              className="w-7 h-7 rounded-lg border border-[#E6D6BD] bg-[#FAF6F0] hover:border-[#C8452A] text-xs font-bold text-[#1F1F1F] flex items-center justify-center disabled:opacity-40 cursor-pointer"
                            >
                              +
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Notes */}
              <div>
                <label className="block text-xs font-bold text-[#4A4540] mb-1">
                  Additional Notes / Requirements <span className="text-[#A09890] font-normal">(optional)</span>
                </label>
                <textarea
                  rows={2}
                  placeholder="Fabric preference, delivery date, print placement..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  disabled={loading}
                  className="w-full p-2.5 bg-white border border-[#E6D6BD] rounded-xl text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#C8452A]/20 focus:border-[#C8452A] transition-all disabled:opacity-60 resize-none"
                />
              </div>

              {/* Optional Customer Reference Image Attachment */}
              <div>
                <label className="block text-xs font-bold text-[#4A4540] mb-1">
                  Reference Image <span className="text-[#A09890] font-normal">(optional — PNG, JPG, WEBP)</span>
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-[#E6D6BD] hover:border-[#C8452A] text-xs font-semibold text-[#4A4540] cursor-pointer transition-colors">
                    <Upload className="w-3.5 h-3.5 text-[#C8452A]" />
                    <span>{modalRefFiles.length > 0 ? 'Add another image' : 'Attach image'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      disabled={loading}
                      hidden
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file) return;
                        if (!['image/png', 'image/jpeg', 'image/jpg', 'image/webp'].includes(file.type)) {
                          setError('Reference image must be PNG, JPG, JPEG, or WEBP.');
                          return;
                        }
                        if (file.size > 5 * 1024 * 1024) {
                          setError('Reference image must be smaller than 5 MB.');
                          return;
                        }
                        const reader = new FileReader();
                        reader.onload = () => {
                          if (typeof reader.result === 'string') {
                            setError(null);
                            setModalRefFiles((prev) => [
                              ...prev.slice(0, 2),
                              { label: file.name, dataUrl: reader.result as string },
                            ]);
                          }
                        };
                        reader.readAsDataURL(file);
                      }}
                    />
                  </label>
                  {modalRefFiles.map((rf, idx) => (
                    <span
                      key={idx}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FAF6F0] border border-[#E6D6BD] text-[11px] font-medium text-[#1F1F1F]"
                    >
                      <span className="max-w-[120px] truncate">{rf.label}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setModalRefFiles((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="text-[#7A746E] hover:text-[#C8452A] cursor-pointer"
                        aria-label="Remove reference image"
                      >
                        &times;
                      </button>
                    </span>
                  ))}
                </div>
              </div>

              {/* Status Message */}
              {(loading || downloadingPreview) && statusMessage && (
                <div className="flex items-center gap-2 text-xs font-medium text-[#C8452A] bg-[#FFF5F2] p-2.5 rounded-xl border border-[#C8452A]/20">
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  <span>{statusMessage}</span>
                </div>
              )}

              {/* Modal Actions: Download Without Data (Watermarked) vs Submit Enquiry & Download (Clean) */}
              <div className="pt-2 border-t border-[#EFE6D8] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
                <button
                  type="button"
                  onClick={handleDownloadWithoutData}
                  disabled={loading || downloadingPreview}
                  className="px-4 py-2.5 rounded-full bg-[#FAF6F0] border border-[#D9C7AC] hover:border-[#C8452A] hover:bg-[#F3E6D3] text-xs font-bold text-[#1F1F1F] transition-colors disabled:opacity-50 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  title="Download 4 lower-resolution MPSS watermarked previews without filling in the form"
                >
                  {downloadingPreview ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#C8452A]" />
                      <span>Preparing Previews...</span>
                    </>
                  ) : (
                    <>
                      <Download className="w-3.5 h-3.5 text-[#C8452A]" />
                      <span>Download Without Data</span>
                    </>
                  )}
                </button>

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    disabled={loading || downloadingPreview}
                    className="px-4 py-2.5 rounded-full border border-[#E6D6BD] text-xs font-bold text-[#4A4540] hover:bg-[#FAF6F0] transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={loading || downloadingPreview}
                    className="px-5 py-2.5 rounded-full bg-[#C8452A] text-white text-xs sm:text-sm font-bold shadow-md hover:bg-[#B03820] active:scale-[0.98] transition-all disabled:opacity-50 inline-flex items-center gap-2 cursor-pointer"
                  >
                    {loading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Submitting...</span>
                      </>
                    ) : (
                      <>
                        <Download className="w-4 h-4" />
                        <span>Submit Enquiry & Download</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
