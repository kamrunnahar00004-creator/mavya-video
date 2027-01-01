import "server-only";

/**
 * Test accounts that must never start a paid AI call (Gemini, fal/Kling). Founder 2027-01-01: live stress tests on
 * the QA account may use the approved hook cache, exports and the editor, but no AI call runs without the founder's yes.
 * Listed by user id in MAVYA_NO_PAID_USERS (comma separated); unset means nobody is blocked.
 */
export function noPaidUsers(list = process.env.MAVYA_NO_PAID_USERS): string[] {
  return (list ?? "").split(",").map((s) => s.trim().toLowerCase()).filter((s) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s));
}

export function noPaidCalls(who: string | null | undefined, list = process.env.MAVYA_NO_PAID_USERS): boolean {
  return Boolean(who) && noPaidUsers(list).includes((who as string).toLowerCase());
}

export const NO_PAID_MESSAGE = "AI is turned off for this test account.";

export function noPaidReply(): Response {
  return Response.json({ error: NO_PAID_MESSAGE }, { status: 403 });
}
