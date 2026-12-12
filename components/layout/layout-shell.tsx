"use client";

import React from "react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { CartProvider } from "@/lib/cart-context";
import { UserProvider, useUser } from "@/lib/user-context";

// Lazy-load non-home shell components so Landing (/) and Custom Studio ship minimal JS
const Header = dynamic(() => import("@/components/layout/header"), { ssr: true });
const Footer = dynamic(() => import("@/components/layout/footer"), { ssr: true });
const ProfileSettingsModal = dynamic(
  () => import("@/components/profile/profile-settings-modal"),
  { ssr: false }
);

function ShellContent({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, isProfileModalOpen } = useUser();
  const isStudio =
    pathname?.startsWith("/customization") || pathname?.startsWith("/custom-studio");
  const isHome = pathname === "/";
  const isAdminRoute = pathname?.startsWith("/admin");

  return (
    <>
      {isStudio || isAdminRoute ? (
        <>{children}</>
      ) : isHome ? (
        <main className="min-h-screen lg:h-screen lg:overflow-hidden">{children}</main>
      ) : (
        <>
          <Header />
          <main className="flex-1 pt-16 lg:pt-20">{children}</main>
          <Footer />
        </>
      )}
      {user && isProfileModalOpen && <ProfileSettingsModal />}
    </>
  );
}

export default function LayoutShell({ children }: { children: React.ReactNode }) {
  return (
    <UserProvider>
      <CartProvider>
        <ShellContent>{children}</ShellContent>
      </CartProvider>
    </UserProvider>
  );
}
