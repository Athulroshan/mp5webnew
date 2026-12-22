import crypto from "crypto";

function getSupabaseConfig() {
  const url = (
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.SUPABASE_URL ||
    ""
  )
    .trim()
    .replace(/\/+$/, "");
  const serviceKey = (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SERVICE_KEY ||
    process.env.SUPABASE_SECRET_KEY ||
    ""
  ).trim();
  const anonKey = (
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY ||
    ""
  ).trim();
  return { url, serviceKey, anonKey };
}

function assertSupabaseAdminConfig() {
  const cfg = getSupabaseConfig();
  const missing: string[] = [];
  if (!cfg.url) missing.push("NEXT_PUBLIC_SUPABASE_URL (or SUPABASE_URL)");
  if (!cfg.serviceKey) missing.push("SUPABASE_SERVICE_ROLE_KEY");
  if (missing.length > 0) {
    throw new Error(
      `Supabase server authentication environment variables are not configured (missing: ${missing.join(", ")}).`
    );
  }
  return cfg;
}

export function resolveRequestOrigin(
  requestUrl?: string,
  originHeader?: string | null
): string {
  for (const candidate of [originHeader, requestUrl]) {
    if (candidate) {
      try {
        const u = new URL(candidate);
        if (u.protocol === "http:" || u.protocol === "https:") {
          return `${u.protocol}//${u.host}`;
        }
      } catch {
        // continue
      }
    }
  }
  const envUrl = (process.env.NEXT_PUBLIC_APP_URL || "").trim().replace(/\/+$/, "");
  if (envUrl && envUrl.startsWith("http")) return envUrl;
  return "http://localhost:3000";
}

function adminHeaders(serviceKey: string): Record<string, string> {
  return {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    "Content-Type": "application/json",
  };
}

export async function findSupabaseUserByEmail(email: string): Promise<any | null> {
  const { url, serviceKey } = getSupabaseConfig();
  if (!url || !serviceKey) return null;

  const target = email.trim().toLowerCase();
  for (let page = 1; page <= 10; page += 1) {
    const res = await fetch(`${url}/auth/v1/admin/users?page=${page}&per_page=100`, {
      headers: adminHeaders(serviceKey),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = await res.json().catch(() => ({}));
    const users = Array.isArray(data?.users) ? data.users : [];
    const found = users.find((u: any) => (u?.email || "").trim().toLowerCase() === target);
    if (found) return found;
    if (users.length < 100) break;
  }
  return null;
}

export async function verifySupabasePasswordLogin(
  email: string,
  password: string
): Promise<{ uid: string; email: string } | null> {
  const { url, anonKey, serviceKey } = getSupabaseConfig();
  const apiKey = anonKey || serviceKey;
  if (!url || !apiKey) return null;

  try {
    const res = await fetch(`${url}/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: {
        apikey: apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: email.trim().toLowerCase(),
        password,
      }),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = await res.json().catch(() => null);
    if (!data?.user?.id || !data?.user?.email) return null;
    return {
      uid: data.user.id,
      email: data.user.email,
    };
  } catch {
    return null;
  }
}

export interface ProvisionStaffAuthResult {
  supabaseUid: string;
  emailSent: boolean;
  deliveryMethod: "supabase_invite" | "password_set" | "setup_link";
  actionLink?: string;
  warning?: string;
}

export async function createOrInviteSupabaseStaffUser(opts: {
  email: string;
  name: string;
  role: "admin" | "inspector";
  initialPassword?: string;
  requestUrl?: string;
  originHeader?: string | null;
}): Promise<ProvisionStaffAuthResult> {
  const { url, serviceKey } = assertSupabaseAdminConfig();

  const normalizedEmail = opts.email.trim().toLowerCase();
  const redirectTo = `${resolveRequestOrigin(opts.requestUrl, opts.originHeader)}/reset-password`;
  const existing = await findSupabaseUserByEmail(normalizedEmail);

  // If explicit starter password provided, provision directly via Supabase Admin API
  if (opts.initialPassword && opts.initialPassword.trim().length >= 8) {
    const uid = await setSupabaseUserPassword({
      supabaseUid: existing?.id,
      email: normalizedEmail,
      name: opts.name,
      role: opts.role,
      password: opts.initialPassword,
    });
    return {
      supabaseUid: uid,
      emailSent: false,
      deliveryMethod: "password_set",
    };
  }

  // Default secure invite flow: send email invitation / password setup via Supabase Auth
  if (!existing) {
    const inviteRes = await fetch(`${url}/auth/v1/invite`, {
      method: "POST",
      headers: adminHeaders(serviceKey),
      body: JSON.stringify({
        email: normalizedEmail,
        data: { name: opts.name.trim(), role: opts.role },
        redirect_to: redirectTo,
      }),
    });
    const inviteJson = await inviteRes.json().catch(() => ({}));
    if (inviteRes.ok && inviteJson?.id) {
      await fetch(`${url}/auth/v1/admin/users/${inviteJson.id}`, {
        method: "PUT",
        headers: adminHeaders(serviceKey),
        body: JSON.stringify({
          app_metadata: { role: opts.role },
        }),
      }).catch(() => {});

      return {
        supabaseUid: inviteJson.id,
        emailSent: true,
        deliveryMethod: "supabase_invite",
      };
    }

    // Fallback when Supabase built-in SMTP rejects or rate-limits outbound invite email
    const randomStarter = crypto.randomBytes(24).toString("base64url") + "!A1";
    const createdUid = await setSupabaseUserPassword({
      email: normalizedEmail,
      name: opts.name,
      role: opts.role,
      password: randomStarter,
    });

    const linkRes = await fetch(`${url}/auth/v1/admin/generate_link`, {
      method: "POST",
      headers: adminHeaders(serviceKey),
      body: JSON.stringify({
        type: "recovery",
        email: normalizedEmail,
        redirect_to: redirectTo,
      }),
    });
    const linkJson = await linkRes.json().catch(() => ({}));

    return {
      supabaseUid: createdUid,
      emailSent: false,
      deliveryMethod: "setup_link",
      actionLink: linkJson?.action_link,
      warning:
        inviteJson?.msg ||
        inviteJson?.message ||
        "Account created in Supabase Auth. Invite email could not be sent automatically; share the generated one-time setup link or set a temporary password.",
    };
  }

  // Existing Supabase user without local User row: sync metadata & generate setup link
  await fetch(`${url}/auth/v1/admin/users/${existing.id}`, {
    method: "PUT",
    headers: adminHeaders(serviceKey),
    body: JSON.stringify({
      email_confirm: true,
      ban_duration: "none",
      app_metadata: { role: opts.role },
      user_metadata: { ...(existing.user_metadata || {}), name: opts.name.trim(), role: opts.role },
    }),
  });

  const recLinkRes = await fetch(`${url}/auth/v1/admin/generate_link`, {
    method: "POST",
    headers: adminHeaders(serviceKey),
    body: JSON.stringify({
      type: "recovery",
      email: normalizedEmail,
      redirect_to: redirectTo,
    }),
  });
  const recLinkJson = await recLinkRes.json().catch(() => ({}));
  return {
    supabaseUid: existing.id,
    emailSent: false,
    deliveryMethod: "setup_link",
    actionLink: recLinkJson?.action_link,
  };
}

export async function setSupabaseUserPassword(opts: {
  supabaseUid?: string | null;
  email: string;
  name?: string;
  role?: string;
  password: string;
  banInactive?: boolean;
}): Promise<string> {
  const { url, serviceKey } = assertSupabaseAdminConfig();

  const normalizedEmail = opts.email.trim().toLowerCase();
  let uid = opts.supabaseUid || null;
  if (!uid) {
    const found = await findSupabaseUserByEmail(normalizedEmail);
    uid = found?.id || null;
  }

  if (uid) {
    const updRes = await fetch(`${url}/auth/v1/admin/users/${uid}`, {
      method: "PUT",
      headers: adminHeaders(serviceKey),
      body: JSON.stringify({
        password: opts.password,
        email_confirm: true,
        ...(opts.banInactive !== undefined
          ? { ban_duration: opts.banInactive ? "876000h" : "none" }
          : {}),
        ...(opts.role ? { app_metadata: { role: opts.role } } : {}),
        ...(opts.name || opts.role
          ? {
              user_metadata: {
                ...(opts.name ? { name: opts.name.trim() } : {}),
                ...(opts.role ? { role: opts.role } : {}),
              },
            }
          : {}),
      }),
    });
    const updJson = await updRes.json().catch(() => ({}));
    if (!updRes.ok) {
      throw new Error(
        updJson?.msg || updJson?.message || "Failed to set password in Supabase Auth."
      );
    }
    return uid;
  }

  const createRes = await fetch(`${url}/auth/v1/admin/users`, {
    method: "POST",
    headers: adminHeaders(serviceKey),
    body: JSON.stringify({
      email: normalizedEmail,
      password: opts.password,
      email_confirm: true,
      app_metadata: { role: opts.role || "inspector" },
      user_metadata: {
        name: (opts.name || "MPSS User").trim(),
        role: opts.role || "inspector",
      },
      ...(opts.banInactive ? { ban_duration: "876000h" } : {}),
    }),
  });
  const created = await createRes.json().catch(() => ({}));
  if (!createRes.ok || !created?.id) {
    throw new Error(
      created?.msg || created?.message || "Failed to create Supabase Auth account."
    );
  }
  return created.id;
}

export async function syncSupabaseUserRoleAndStatus(opts: {
  supabaseUid?: string | null;
  email: string;
  role: string;
  isActive: boolean;
}): Promise<string | null> {
  const { url, serviceKey } = getSupabaseConfig();
  if (!url || !serviceKey) return opts.supabaseUid || null;

  let uid = opts.supabaseUid || null;
  if (!uid) {
    const existing = await findSupabaseUserByEmail(opts.email);
    uid = existing?.id || null;
  }
  if (!uid) return null;

  await fetch(`${url}/auth/v1/admin/users/${uid}`, {
    method: "PUT",
    headers: adminHeaders(serviceKey),
    body: JSON.stringify({
      app_metadata: { role: opts.role },
      user_metadata: { role: opts.role },
      ban_duration: opts.isActive ? "none" : "876000h",
    }),
  }).catch(() => {});

  return uid;
}

export async function triggerSupabasePasswordRecovery(opts: {
  email: string;
  name?: string;
  role?: string;
  supabaseUid?: string | null;
  requestUrl?: string;
  originHeader?: string | null;
}): Promise<{
  supabaseUid: string | null;
  emailSent: boolean;
  actionLink?: string;
  deliveryError?: string;
}> {
  const { url, serviceKey, anonKey } = assertSupabaseAdminConfig();
  const recoveryApiKey = anonKey || serviceKey;

  const normalizedEmail = opts.email.trim().toLowerCase();
  const redirectTo = `${resolveRequestOrigin(opts.requestUrl, opts.originHeader)}/reset-password`;

  let uid = opts.supabaseUid || null;
  if (!uid) {
    const found = await findSupabaseUserByEmail(normalizedEmail);
    uid = found?.id || null;
  }

  // Ensure legacy DB staff accounts exist cleanly in Supabase Auth before sending recovery
  if (!uid) {
    const randomStarter = crypto.randomBytes(24).toString("base64url") + "!A1";
    uid = await setSupabaseUserPassword({
      email: normalizedEmail,
      name: opts.name,
      role: opts.role,
      password: randomStarter,
    });
  }

  const recoverRes = await fetch(`${url}/auth/v1/recover`, {
    method: "POST",
    headers: {
      apikey: recoveryApiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      email: normalizedEmail,
      redirect_to: redirectTo,
    }),
  });

  if (recoverRes.ok) {
    return { supabaseUid: uid, emailSent: true };
  }

  const recoverErrJson = await recoverRes.json().catch(() => ({}));
  const deliveryError =
    recoverErrJson?.msg ||
    recoverErrJson?.error_description ||
    recoverErrJson?.message ||
    `Supabase recovery email failed (HTTP ${recoverRes.status}).`;

  // Generate direct recovery action link as fallback for Super Admin visibility
  const linkRes = await fetch(`${url}/auth/v1/admin/generate_link`, {
    method: "POST",
    headers: adminHeaders(serviceKey),
    body: JSON.stringify({
      type: "recovery",
      email: normalizedEmail,
      redirect_to: redirectTo,
    }),
  });
  const linkJson = await linkRes.json().catch(() => ({}));
  if (!linkRes.ok || !linkJson?.action_link) {
    throw new Error(
      `${deliveryError} Additionally, fallback recovery link generation failed.`
    );
  }

  return {
    supabaseUid: uid,
    emailSent: false,
    actionLink: linkJson.action_link,
    deliveryError,
  };
}

export async function updateSupabasePasswordWithRecoveryToken(opts: {
  accessToken?: string;
  tokenHash?: string;
  type?: string;
  newPassword: string;
}): Promise<{ uid: string; email: string }> {
  const { url, anonKey, serviceKey } = getSupabaseConfig();
  const apiKey = anonKey || serviceKey;
  if (!url || !apiKey) {
    throw new Error("Supabase Auth is not configured (missing Supabase URL or key).");
  }

  let bearerToken = opts.accessToken?.trim() || "";

  if (!bearerToken && opts.tokenHash?.trim()) {
    const verifyRes = await fetch(`${url}/auth/v1/verify`, {
      method: "POST",
      headers: {
        apikey: apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        type: opts.type || "recovery",
        token_hash: opts.tokenHash.trim(),
      }),
      cache: "no-store",
    });
    const verifyJson = await verifyRes.json().catch(() => ({}));
    if (!verifyRes.ok || !verifyJson?.access_token) {
      throw new Error(
        verifyJson?.msg ||
          verifyJson?.error_description ||
          verifyJson?.message ||
          "Invalid or expired password recovery link."
      );
    }
    bearerToken = verifyJson.access_token;
  }

  if (!bearerToken) {
    throw new Error("Missing recovery access token.");
  }

  const res = await fetch(`${url}/auth/v1/user`, {
    method: "PUT",
    headers: {
      apikey: apiKey,
      Authorization: `Bearer ${bearerToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ password: opts.newPassword }),
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.id || !data?.email) {
    throw new Error(
      data?.msg || data?.message || "Invalid or expired password recovery link."
    );
  }
  return { uid: data.id, email: data.email };
}
