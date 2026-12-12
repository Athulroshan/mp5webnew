import React from 'react';
import { notFound } from 'next/navigation';
import { cookies } from 'next/headers';
import Link from 'next/link';
import { prisma } from '@/lib/prisma';
import { verifyToken } from '@/lib/auth';
import { isAdminRole } from '@/lib/roles';
import { INSPECTOR_SESSION_COOKIE, verifyVisitorSession } from '@/lib/session-token';
import { QAStepperWizard } from '@/components/inspections/qa-stepper-wizard';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Edit QA Inspection | MPSS Digitization System',
};

export default async function EditInspectionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const cookieStore = await cookies();
  const authToken = cookieStore.get('auth_token')?.value;
  const visitorCookie = cookieStore.get(INSPECTOR_SESSION_COOKIE)?.value;

  let userRole = 'inspector';
  let userId = visitorCookie ? verifyVisitorSession(visitorCookie) || '' : '';

  if (authToken) {
    const payload = verifyToken(authToken);
    if (payload) {
      if (payload.id === 'admin') {
        userRole = 'admin';
        userId = 'admin';
      } else {
        const dbUser = await prisma.user.findUnique({
          where: { id: payload.id },
          select: { id: true, role: true, isActive: true, tokenVersion: true },
        });
        if (dbUser && dbUser.isActive && (payload.tv ?? 1) === dbUser.tokenVersion) {
          userRole = dbUser.role;
          userId = dbUser.id;
        }
      }
    }
  }

  const inspection = await prisma.inspection.findUnique({
    where: { id },
    include: {
      measurements: true,
      defects: true,
      photos: true,
    },
  });

  if (!inspection) {
    notFound();
  }

  // Verify ownership: users can only open their own inspections unless admin/superadmin (read-only)
  const isOwner = Boolean(userId && inspection.userId === userId);
  if (!isOwner && !isAdminRole(userRole)) {
    return (
      <div className="min-h-screen bg-[#FBF3E8] flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-3xl p-8 border border-[#E8DAC8] shadow-sm text-center">
          <div className="w-14 h-14 bg-red-50 text-red-600 rounded-2xl flex items-center justify-center mx-auto mb-4 border border-red-200">
            <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
          <h2 className="text-xl font-bold text-[#1F1F1F] mb-2">Access Denied</h2>
          <p className="text-sm text-[#7A746E] mb-6">
            This quality inspection report belongs to another user and is isolated for security. You do not have permission to view or edit it.
          </p>
          <Link
            href="/inspections"
            className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-full bg-[#C8452A] text-white font-semibold text-sm hover:bg-[#B33B22] transition-colors shadow-sm"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
            Back to My Inspections
          </Link>
        </div>
      </div>
    );
  }

  // Parse measurements actualValues JSON
  const formattedMeasurements = inspection.measurements.map((m: any) => ({
    ...m,
    actualValues: m.actualValues ? JSON.parse(m.actualValues) : [],
  }));

  const initialData = {
    ...inspection,
    isReadOnly: false,
    measurements: formattedMeasurements,
  };

  return <QAStepperWizard initialData={initialData} />;
}
