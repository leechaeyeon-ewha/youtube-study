import { createClient, type User } from "@supabase/supabase-js";

function getBearerToken(req: Request): string | null {
  const authHeader = req.headers.get("authorization");
  const token = authHeader?.replace(/^Bearer\s+/i, "").trim();
  return token || null;
}

async function getUserFromRequest(req: Request): Promise<User | null> {
  const token = getBearerToken(req);
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!token || !supabaseUrl || !supabaseAnonKey) return null;

  const anon = createClient(supabaseUrl, supabaseAnonKey);
  const {
    data: { user },
  } = await anon.auth.getUser(token);
  return user ?? null;
}

export type RequireParentResult =
  | { kind: "unauthorized" }
  | { kind: "forbidden"; reason: "role" | "inactive" | "password" }
  | { kind: "server_error" }
  | { kind: "ok"; user: User; mayReadChildData: boolean };

function passwordGateBlocks(
  mustChange: boolean,
  tempExpiresAt: string | null
): boolean {
  if (mustChange) return true;
  if (!tempExpiresAt) return false;
  const t = Date.parse(tempExpiresAt);
  if (!Number.isFinite(t)) return false;
  return Date.now() > t;
}

export async function requireParent(req: Request): Promise<RequireParentResult> {
  const user = await getUserFromRequest(req);
  if (!user) return { kind: "unauthorized" };

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) return { kind: "server_error" };

  const admin = createClient(supabaseUrl, serviceRoleKey);

  const [{ data: profile, error: profErr }, { data: account, error: acctErr }] =
    await Promise.all([
      admin.from("profiles").select("role").eq("id", user.id).maybeSingle(),
      admin
        .from("parent_accounts")
        .select("is_active, must_change_password, temp_password_expires_at")
        .eq("id", user.id)
        .maybeSingle(),
    ]);

  if (profErr || acctErr) return { kind: "server_error" };
  if (profile?.role !== "parent" || !account) {
    return { kind: "forbidden", reason: "role" };
  }
  if (!account.is_active) {
    return { kind: "forbidden", reason: "inactive" };
  }

  const blocked = passwordGateBlocks(
    account.must_change_password === true,
    account.temp_password_expires_at ?? null
  );

  return {
    kind: "ok",
    user,
    mayReadChildData: !blocked,
  };
}