export interface CatalogShadowEnvironment {
  VITE_DIBACHEH_SEARCH_SHADOW_ENABLED?: string;
  VITE_DIBACHEH_SEARCH_RPC_DEPLOYED?: string;
}

/** Shadow comparison is opt-in and fail-closed. Both switches must be explicit. */
export const isCatalogSearchShadowEnabled = (env: CatalogShadowEnvironment): boolean =>
  env.VITE_DIBACHEH_SEARCH_SHADOW_ENABLED === 'true'
  && env.VITE_DIBACHEH_SEARCH_RPC_DEPLOYED === 'true';

export interface CatalogSearchShadowComparison {
  matches: boolean;
  expectedCount: number;
  actualCount: number;
}

/** Compare ordered stable IDs only; never change or replace the live UI results. */
export const compareCatalogSearchIds = (
  expectedIds: number[],
  actualIds: number[],
): CatalogSearchShadowComparison => ({
  matches: expectedIds.length === actualIds.length
    && expectedIds.every((id, index) => id === actualIds[index]),
  expectedCount: expectedIds.length,
  actualCount: actualIds.length,
});
