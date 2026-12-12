import React from "react";
import Link from "next/link";
import Image from "next/image";
import MLogo from "@/components/ui/m-logo";

export default function HomePage() {
  return (
    <div className="min-h-screen lg:h-screen lg:max-h-screen w-full overflow-x-hidden lg:overflow-hidden bg-[#FBF3E8] text-[#1F1F1F] flex flex-col justify-between p-5 sm:p-10 lg:px-16 lg:py-8 relative selection:bg-[#C8452A] selection:text-white">
      {/* ── Background Organic Shapes & Blob Accents ── */}
      <div
        className="absolute -top-32 -left-24 w-[500px] h-[500px] rounded-full bg-[#F3E6D3]/70 blur-3xl pointer-events-none -z-0"
        aria-hidden="true"
      />
      <div
        className="absolute bottom-[-10%] right-[-5%] w-[550px] h-[550px] rounded-full bg-[#F3E6D3]/50 blur-3xl pointer-events-none -z-0"
        aria-hidden="true"
      />

      {/* Thin curved terracotta line accent in bottom-left */}
      <svg
        className="absolute bottom-0 left-0 w-72 h-72 pointer-events-none z-0 opacity-40"
        viewBox="0 0 320 320"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <path
          d="M -20 280 C 60 280, 140 220, 160 140 C 170 100, 180 30, 240 -10"
          stroke="#C8452A"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <path
          d="M -40 320 C 50 320, 160 260, 190 170"
          stroke="#C8452A"
          strokeWidth="1"
          strokeDasharray="4 6"
          opacity="0.4"
        />
      </svg>

      {/* Small floating terracotta slanted pill accent near the collage */}
      <div
        className="hidden lg:block absolute top-14 left-[48%] xl:left-[50%] w-4 h-14 rounded-full bg-[#C8452A] rotate-[24deg] shadow-xs z-20"
        aria-hidden="true"
      />

      {/* ── Top-Left: Company Logo & Minimal Branding ── */}
      <header className="relative z-30 w-full flex items-center justify-between mb-6 lg:mb-0">
        <Link href="/" className="flex items-center gap-3.5 group">
          <div className="w-12 h-12 flex items-center justify-center rounded-2xl border border-[#E8DAC8] bg-[#FBF3E8] p-1 shadow-xs group-hover:border-[#C8452A] transition-colors">
            <MLogo
              size={38}
              className="group-hover:scale-105 transition-transform"
            />
          </div>
          <div className="flex flex-col">
            <span className="text-xl font-extrabold tracking-tight text-[#1F1F1F] leading-tight">
              MPSS
            </span>
            <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#5C5650]">
              My Profile Sourcing Solutions
            </span>
          </div>
        </Link>
      </header>

      {/* ── Main Hero ── */}
      <div className="relative z-10 w-full flex-1 flex items-center my-auto">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 items-center gap-8 lg:gap-12 xl:gap-16">
          {/* Left Column: Eyebrow + Heading + Paragraph + 2 Buttons */}
          <div className="lg:col-span-6 xl:col-span-6 flex flex-col justify-center max-w-xl">
            <p className="eyebrow-label mb-3 sm:mb-4">
              CUSTOM APPAREL &amp; QUALITY INSPECTION SERVICES
            </p>

            <h1 className="text-3xl sm:text-5xl lg:text-[54px] xl:text-[64px] font-black tracking-[-0.035em] leading-[1.06] text-[#1F1F1F] mb-5">
              My Profile <br />
              <span className="text-[#C8452A]">Sourcing Solutions</span>
            </h1>

            <p className="text-body-warm text-sm sm:text-base lg:text-lg mb-7 sm:mb-8 max-w-[500px]">
              We help brands source and manufacture quality apparel from trusted factories,
              with reliable inspection services at every stage — so you can focus on what you do best.
            </p>

            <div className="flex flex-wrap items-center gap-3 sm:gap-5">
              <Link
                href="/products"
                id="hero-products-pill"
                className="btn-pill-secondary group px-7 py-3 min-h-[44px] text-sm font-bold inline-flex items-center gap-2.5"
              >
                <svg
                  className="w-4 h-4 text-[#C8452A] group-hover:scale-110 transition-transform"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <rect width="8" height="4" x="8" y="2" rx="1" ry="1" />
                  <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
                  <path d="M12 11h4" />
                  <path d="M12 16h4" />
                  <path d="M8 11h.01" />
                  <path d="M8 16h.01" />
                </svg>
                <span>Products</span>
              </Link>

              <Link
                href="/services"
                id="hero-services-pill"
                className="btn-pill-primary group px-7 py-3 min-h-[44px] text-sm font-bold inline-flex items-center gap-2.5"
              >
                <svg
                  className="w-4 h-4 text-white fill-current group-hover:scale-110 transition-transform"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z" />
                </svg>
                <span>Services</span>
              </Link>
            </div>
          </div>

          {/* Right Column: Optimized Hero Collage */}
          <div className="lg:col-span-6 xl:col-span-6 flex items-center justify-center lg:justify-end relative">
            <div className="relative w-full max-w-[520px] lg:max-w-none lg:w-[110%] lg:-mr-12 xl:-mr-16">
              <div className="relative rounded-[24px] lg:rounded-l-[32px] lg:rounded-r-none overflow-hidden border border-[#E8DAC8]/90 lg:border-r-0 shadow-[0_20px_50px_-15px_rgba(74,69,64,0.18)] bg-[#F3E6D3]">
                <Image
                  src="/hero-collage.jpg"
                  alt="Apparel craftsmanship and quality inspection: sewing machine operator, folded tees, fabric swatches and measuring tape"
                  width={594}
                  height={492}
                  priority
                  fetchPriority="high"
                  sizes="(max-width: 640px) 100vw, (max-width: 1024px) 520px, 55vw"
                  className="w-full h-auto max-h-[48vh] sm:max-h-[58vh] lg:max-h-[66vh] xl:max-h-[70vh] object-cover transition-transform duration-700 hover:scale-[1.01]"
                />

                {/* Floating AQL 2.5 Quality Badge */}
                <div className="absolute bottom-4 left-4 sm:bottom-6 sm:left-6 bg-white/95 backdrop-blur-md px-4 py-2 rounded-full border border-[#E8DAC8] shadow-xs flex items-center gap-2.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#C8452A] animate-pulse" />
                  <span className="text-xs font-bold text-[#1F1F1F]">
                    AQL 2.5 Certified Inspection
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Clean bottom buffer */}
      <div className="w-full h-2" aria-hidden="true" />
    </div>
  );
}
