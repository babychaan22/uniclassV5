// supabase/functions/_shared/validation.ts
//
// Shared request validation utilities for edge functions.

export interface ParsedRequest<T> {
  data: T;
  error?: Response;
}

export async function parseJsonBody<T extends Record<string, unknown>>(
  req: Request,
  requiredFields: (keyof T)[] = [],
  maxSize = 12000
): Promise<ParsedRequest<T>> {
  let body: T;
  try {
    body = await req.json();
  } catch {
    return {
      data: {} as T,
      error: new Response(JSON.stringify({ error: 'Request body must be valid JSON.' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      }),
    };
  }

  for (const field of requiredFields) {
    if (!(field in body) || body[field] === undefined || body[field] === null) {
      return {
        data: body,
        error: new Response(JSON.stringify({ error: `Missing required field: "${String(field)}".` }), {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        }),
      };
    }
  }

  // Check for oversized string fields
  for (const [key, value] of Object.entries(body)) {
    if (typeof value === 'string' && value.length > maxSize) {
      return {
        data: body,
        error: new Response(JSON.stringify({ error: `Field "${key}" exceeds maximum length of ${maxSize} characters.` }), {
          status: 413,
          headers: { 'Content-Type': 'application/json' },
        }),
      };
    }
  }

  return { data: body };
}

export function validatePrompt(prompt: string, maxLength = 12000): string | null {
  if (!prompt || typeof prompt !== 'string') {
    return '"prompt" is required and must be a string.';
  }
  if (prompt.length > maxLength) {
    return `Prompt is too long (max ${maxLength} characters).`;
  }
  return null;
}