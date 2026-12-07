import "server-only";

/**
 * LOCAL DESIGN PREVIEW ONLY — used when Supabase isn't connected yet AND we're
 * in development (getAuthConfig() refuses to run without Supabase in production).
 *
 * It lets you click through the sign-in screens without sending real email:
 * the verification code is always 123456. Nothing here touches the real flow;
 * once the Supabase variables are set, the actions never call this file.
 * Delete it in Stage 3.
 */
export const PREVIEW_CODE = "123456";

export function previewCheckCode(code: string) {
  return code === PREVIEW_CODE;
}
