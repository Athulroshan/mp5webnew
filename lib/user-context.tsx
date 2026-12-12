/**
 * Global User & Profile Context
 * Manages authenticated user state, profile photo (scoped per user ID),
 * profile settings modal, and server session synchronization.
 */
"use client";

import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import { formatRoleTitle } from "@/lib/roles";

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: string;
  avatarUrl: string | null;
  mustChangePassword?: boolean;
}

interface UserContextType {
  user: UserProfile | null;
  loading: boolean;
  setUser: React.Dispatch<React.SetStateAction<UserProfile | null>>;
  refreshUser: () => Promise<void>;
  updateAvatar: (newUrl: string | null) => void;
  updateProfile: (data: Partial<UserProfile>) => void;
  logout: () => Promise<void>;
  isProfileModalOpen: boolean;
  openProfileModal: () => void;
  closeProfileModal: () => void;
}

const UserContext = createContext<UserContextType | undefined>(undefined);

function getScopedAvatar(userId: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return localStorage.getItem(`mpss_avatar_${userId}`);
  } catch {
    return null;
  }
}

export function getRoleDisplayLabel(user: UserProfile | null): string {
  if (!user) return "";
  if (user.role === "superadmin" || user.role === "admin" || user.role === "inspector") {
    return formatRoleTitle(user.role);
  }
  return user.name || "User";
}

export function UserProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);

  const refreshUser = useCallback(async () => {
    try {
      const token =
        typeof window !== "undefined" ? localStorage.getItem("auth_token") : null;
      const headers: Record<string, string> = {};
      if (token) {
        headers["Authorization"] = `Bearer ${token}`;
      }

      const res = await fetch("/api/auth/me?optional=1", {
        headers,
        credentials: "include",
        cache: "no-store",
      });

      if (!res.ok) {
        setUser(null);
        if (typeof window !== "undefined") {
          localStorage.removeItem("user_profile");
          if (res.status === 401) {
            localStorage.removeItem("auth_token");
            localStorage.removeItem("user");
          }
        }
        return;
      }

      const json = await res.json();
      const apiUser = json?.data?.user;
      if (apiUser && apiUser.id) {
        const profile: UserProfile = {
          id: apiUser.id,
          name: apiUser.name || (apiUser.role === "admin" ? "Admin" : "Inspector"),
          email: apiUser.email || "",
          role: apiUser.role || "user",
          avatarUrl: apiUser.avatar || getScopedAvatar(apiUser.id) || null,
          mustChangePassword: Boolean(apiUser.mustChangePassword),
        };
        setUser(profile);
        if (typeof window !== "undefined") {
          localStorage.setItem("user", JSON.stringify(profile));
        }
      } else {
        setUser(null);
      }
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const updateAvatar = (newUrl: string | null) => {
    setUser((prev) => {
      if (!prev) return null;
      if (typeof window !== "undefined") {
        if (newUrl) {
          localStorage.setItem(`mpss_avatar_${prev.id}`, newUrl);
        } else {
          localStorage.removeItem(`mpss_avatar_${prev.id}`);
        }
      }
      return { ...prev, avatarUrl: newUrl };
    });
  };

  const updateProfile = (data: Partial<UserProfile>) => {
    setUser((prev) => {
      if (!prev) return null;
      const updated = { ...prev, ...data };
      if (typeof window !== "undefined") {
        if (data.avatarUrl !== undefined) {
          if (data.avatarUrl) {
            localStorage.setItem(`mpss_avatar_${prev.id}`, data.avatarUrl);
          } else {
            localStorage.removeItem(`mpss_avatar_${prev.id}`);
          }
        }
        localStorage.setItem("user", JSON.stringify(updated));
      }
      return updated;
    });
  };

  const logout = async () => {
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "include",
      });
    } catch {
      // ignore network error during logout
    }
    setUser(null);
    if (typeof window !== "undefined") {
      localStorage.removeItem("user_profile");
      localStorage.removeItem("auth_token");
      localStorage.removeItem("user");
    }
  };

  const openProfileModal = () => setIsProfileModalOpen(true);
  const closeProfileModal = () => setIsProfileModalOpen(false);

  return (
    <UserContext.Provider
      value={{
        user,
        loading,
        setUser,
        refreshUser,
        updateAvatar,
        updateProfile,
        logout,
        isProfileModalOpen,
        openProfileModal,
        closeProfileModal,
      }}
    >
      {children}
    </UserContext.Provider>
  );
}

export function useUser() {
  const context = useContext(UserContext);
  if (!context) {
    throw new Error("useUser must be used within a UserProvider");
  }
  return context;
}
