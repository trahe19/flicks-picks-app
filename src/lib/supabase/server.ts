import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { Database } from "@/types/database";

/**
 * Who's signed in, checked from the signed session token right here instead of a round trip to
 * the auth server on every page (that trip ran two or three times per page). Supabase verifies the
 * token's signature with its published keys; with older shared-secret keys it falls back to asking
 * the auth server, exactly as before. Same shape as getUser() for the fields the app reads.
 */
function fastUser<T extends { auth: { getUser: (jwt?: string) => Promise<unknown>; getClaims: () => Promise<{ data: { claims: Record<string, unknown> } | null; error: unknown }> } }>(client: T): T {
  const original = client.auth.getUser.bind(client.auth);
  client.auth.getUser = (async (jwt?: string) => {
    if (jwt) return original(jwt);
    const { data, error } = await client.auth.getClaims();
    const c = data?.claims as { sub?: string; email?: string; user_metadata?: Record<string, unknown>; app_metadata?: Record<string, unknown>; aud?: string; role?: string } | undefined;
    if (!c?.sub) return { data: { user: null }, error };
    return {
      data: { user: { id: c.sub, email: c.email, user_metadata: c.user_metadata ?? {}, app_metadata: c.app_metadata ?? {}, aud: c.aud ?? "authenticated", role: c.role, created_at: "" } },
      error: null,
    };
  }) as T["auth"]["getUser"];
  return client;
}

export async function createClient() {
  const cookieStore = await cookies();

  return fastUser(createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // setAll called from a Server Component — middleware handles refresh
          }
        },
      },
    }
  ));
}

export async function createServiceClient() {
  const cookieStore = await cookies();

  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {}
        },
      },
    }
  );
}
