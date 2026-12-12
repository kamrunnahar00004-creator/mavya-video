import type { NextRequest } from "next/server";
import { getSessionUser } from "@/lib/supabase/server";
import { afterSignIn } from "@/lib/server/after-sign-in";

/** After a password sign-in or sign-up (src/components/auth-modal.tsx). Google skips this hop: /auth/callback runs the same afterSignIn. */
export async function GET(request: NextRequest) {
  return afterSignIn(request, await getSessionUser());
}
