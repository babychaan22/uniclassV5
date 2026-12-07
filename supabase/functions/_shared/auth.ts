// supabase/functions/_shared/auth.ts
//
// Shared authentication utilities for edge functions.
// Verifies the caller is an authenticated Supabase user.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

export interface AuthenticatedUser {
  id: string;
  email?: string;
  role?: string;
  user_metadata?: Record<string, unknown>;
}

export async function verifyAuth(req: Request): Promise<{ user: AuthenticatedUser; supabaseClient: ReturnType<typeof createClient> } | Response> {
  const supabaseClient = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_ANON_KEY') ?? '',
    { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } },
  );

  const { data: { user }, error: authError } = await supabaseClient.auth.getUser();
  
  if (authError || !user) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  return {
    user: {
      id: user.id,
      email: user.email,
      role: user.user_metadata?.role ?? 'user',
      user_metadata: user.user_metadata,
    },
    supabaseClient,
  };
}

export async function requireTeacherRole(user: AuthenticatedUser): Promise<Response | null> {
  if (user.role !== 'teacher' && user.role !== 'admin') {
    return new Response(JSON.stringify({ error: 'Teacher role required' }), {
      status: 403,
      headers: { 'Content-Type': 'application/json' },
    });
  }
  return null;
}