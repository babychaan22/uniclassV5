// supabase/functions/_shared/rateLimit.ts
//
// Shared rate limiting utilities for edge functions.
// Enforces per-user burst + daily caps via Postgres RPC.

import { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';

export interface RateLimitOptions {
  kind: string;
  supabaseClient: SupabaseClient;
}

export async function checkRateLimit({ kind, supabaseClient }: RateLimitOptions): Promise<Response | null> {
  const { error: rateLimitError } = await supabaseClient.rpc('consume_ai_call_quota', { p_kind: kind });
  if (rateLimitError) {
    return new Response(JSON.stringify({ error: rateLimitError.message }), {
      status: 429,
      headers: { 'Content-Type': 'application/json' },
    });
  }
  return null;
}