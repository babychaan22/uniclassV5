// supabase/functions/_shared/aiModels.ts
//
// Shared AI model discovery and fallback utilities.

export interface ModelChainOptions {
  configuredModel?: string;
  cacheKey: string;
  cacheTtlMs: number;
  fetchModels: (apiKey: string) => Promise<string[]>;
}

let modelCache: Map<string, { expiresAt: number; models: string[] }> = new Map();

export async function getModelChain(apiKey: string, options: ModelChainOptions): Promise<string[]> {
  const { configuredModel = '', cacheKey, cacheTtlMs, fetchModels } = options;
  
  const models: string[] = configuredModel ? [configuredModel] : [];
  const cached = modelCache.get(cacheKey);
  
  if (cached && cached.expiresAt > Date.now()) {
    return [...new Set([...models, ...cached.models])];
  }
  
  try {
    const discovered = await fetchModels(apiKey);
    if (discovered.length > 0) {
      models.push(...discovered);
      modelCache.set(cacheKey, { models: discovered, expiresAt: Date.now() + cacheTtlMs });
    }
  } catch {
    // The configured model can still be attempted when model discovery fails.
  }
  
  return [...new Set(models)].slice(0, 12);
}

export function clearModelCache(cacheKey?: string): void {
  if (cacheKey) {
    modelCache.delete(cacheKey);
  } else {
    modelCache.clear();
  }
}