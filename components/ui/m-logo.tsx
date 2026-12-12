import React from "react";
import Image from "next/image";

interface MLogoProps {
  size?: number;
  className?: string;
  strokeColor?: string;
}

export default function MLogo({
  size = 44,
  className = "",
}: MLogoProps) {
  return (
    <Image
      src="/logo-m.png"
      alt="MPSS Logo"
      width={size}
      height={size}
      sizes={`${size}px`}
      priority
      className={`object-contain mix-blend-multiply ${className}`}
      style={{ width: size, height: size }}
    />
  );
}
