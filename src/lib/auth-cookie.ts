/** Supabase's sign-in cookie: sb-<project>-auth-token, or its split parts .0, .1 ... Only says a sign-in may exist;
    the page still asks the server who is signed in. */
export function isAuthCookie(name: string) {
  return /^sb-[a-z0-9]+-auth-token(\.\d+)?$/.test(name);
}
