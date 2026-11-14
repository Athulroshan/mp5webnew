'use client';

import React, { useState } from 'react';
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
} from 'lucide-react';
import { watermark } from '@/lib/watermark';

export interface EnquiryFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  style: 'Round neck' | 'Polo';
  colors: { body: string; sleeves: string; collar: string };
  colorsNames?: { body: string; sleeves: string; collar: string };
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
  onRenderRawSides,
}: EnquiryFormModalProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [organization, setOrganization] = useState('');
  const [quantity, setQuantity] = useState('');
  const [sizes, setSizes] = useState('');
  const [notes, setNotes] = useState('');
  const [honeypot, setHoneypot] = useState(''); // Anti-bot honeypot

  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  if (!isOpen) return null;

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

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

    const cleanQuantity = quantity.trim();
    if (!cleanQuantity) {
      setError('Please specify the order quantity.');
      return;
    }

    setLoading(true);
    setStatusMessage('Rendering high-resolution design views...');

    try {
      // 1. Render raw 4 sides with existing studio renderer
      const rawSides = await onRenderRawSides();

      setStatusMessage('Applying "MPS GARMENTS" watermark to exported designs...');

      // 2. Pass every side through watermark() before download or email
      const [frontWm, backWm, leftWm, rightWm] = await Promise.all([
        watermark(rawSides.front, 1000),
        watermark(rawSides.back, 1000),
        watermark(rawSides.left, 1000),
        watermark(rawSides.right, 1000),
      ]);

      setStatusMessage('Sending your enquiry to MPSS Garments...');

      // 3. POST JSON to /api/enquiry
      const response = await fetch('/api/enquiry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: cleanName,
          email: cleanEmail,
          phone: cleanPhone,
          organization: organization.trim(),
          quantity: cleanQuantity,
          sizes: sizes.trim(),
          notes: notes.trim(),
          style,
          colors: {
            body: colors.body,
            sleeves: colors.sleeves,
            collar: colors.collar,
          },
          designs: {
            front: frontWm,
            back: backWm,
            left: leftWm,
            right: rightWm,
          },
          hp: honeypot, // Honeypot field
        }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok || !data.success) {
        throw new Error(data.error || 'Failed to submit enquiry. Please try again.');
      }

      // 4. If response is OK, trigger download of the four watermarked JPGs
      setStatusMessage('Downloading your watermarked designs...');
      setSuccess(true);

      const downloads = [
        { url: frontWm, name: 'tshirt-front.jpg' },
        { url: backWm, name: 'tshirt-back.jpg' },
        { url: leftWm, name: 'tshirt-left.jpg' },
        { url: rightWm, name: 'tshirt-right.jpg' },
      ];

      downloads.forEach((file, idx) => {
        setTimeout(() => {
          triggerDownload(file.url, file.name);
        }, idx * 280);
      });

      // Close modal automatically after brief success view or let user close
      setTimeout(() => {
        onClose();
      }, 3500);
    } catch (err: any) {
      console.error('Enquiry submission error:', err);
      setError(err.message || 'Something went wrong while submitting your enquiry.');
    } finally {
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
                Complete enquiry to download all 4 watermarked designs
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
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
            <div className="py-6 px-4 text-center space-y-3 bg-[#F0FDF4] border border-[#BBF7D0] rounded-2xl animate-in fade-in duration-300">
              <div className="w-12 h-12 mx-auto rounded-full bg-emerald-100 flex items-center justify-center text-emerald-600">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <h3 className="text-base font-bold text-emerald-900">Enquiry Submitted Successfully!</h3>
              <p className="text-xs text-emerald-700 max-w-md mx-auto">
                Your customised T-shirt designs are downloading as 4 watermarked JPG files (Front, Back, Left, Right). We will review your enquiry and get back to you shortly.
              </p>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-5 py-2 rounded-full bg-[#C8452A] text-white font-bold text-xs hover:bg-[#B03820] transition-colors cursor-pointer shadow-xs"
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3.5">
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

              {/* Quantity & Sizes */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#4A4540] mb-1">
                    Order Quantity <span className="text-[#C8452A]">*</span>
                  </label>
                  <div className="relative">
                    <Layers className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#A09890]" />
                    <input
                      type="text"
                      required
                      placeholder="e.g. 50 pcs"
                      value={quantity}
                      onChange={(e) => setQuantity(e.target.value)}
                      disabled={loading}
                      className="w-full pl-9 pr-3 py-2 bg-white border border-[#E6D6BD] rounded-xl text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#C8452A]/20 focus:border-[#C8452A] transition-all disabled:opacity-60"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#4A4540] mb-1">
                    Sizes Breakdown <span className="text-[#A09890] font-normal">(e.g. S-10, M-20)</span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. S-10, M-20"
                    value={sizes}
                    onChange={(e) => setSizes(e.target.value)}
                    disabled={loading}
                    className="w-full px-3 py-2 bg-white border border-[#E6D6BD] rounded-xl text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#C8452A]/20 focus:border-[#C8452A] transition-all disabled:opacity-60"
                  />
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

              {/* Status Message */}
              {loading && statusMessage && (
                <div className="flex items-center gap-2 text-xs font-medium text-[#C8452A] bg-[#FFF5F2] p-2.5 rounded-xl border border-[#C8452A]/20">
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  <span>{statusMessage}</span>
                </div>
              )}

              {/* Submit Action */}
              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={loading}
                  className="px-4 py-2.5 rounded-full border border-[#E6D6BD] text-xs font-bold text-[#4A4540] hover:bg-[#FAF6F0] transition-colors disabled:opacity-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-6 py-2.5 rounded-full bg-[#C8452A] text-white text-xs sm:text-sm font-bold shadow-md hover:bg-[#B03820] active:scale-[0.98] transition-all disabled:opacity-50 flex items-center gap-2 cursor-pointer"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Processing...</span>
                    </>
                  ) : (
                    <>
                      <Download className="w-4 h-4" />
                      <span>Submit & Download Designs</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
