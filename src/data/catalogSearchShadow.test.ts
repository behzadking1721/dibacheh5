import { describe, expect, test } from 'bun:test';
import { compareCatalogSearchIds, isCatalogSearchShadowEnabled } from './catalogSearchShadow';

describe('catalog search shadow rollout gate', () => {
  test('is disabled when environment values are absent or incomplete', () => {
    expect(isCatalogSearchShadowEnabled({})).toBe(false);
    expect(isCatalogSearchShadowEnabled({ VITE_DIBACHEH_SEARCH_SHADOW_ENABLED: 'true' })).toBe(false);
    expect(isCatalogSearchShadowEnabled({ VITE_DIBACHEH_SEARCH_RPC_DEPLOYED: 'true' })).toBe(false);
    expect(isCatalogSearchShadowEnabled({
      VITE_DIBACHEH_SEARCH_SHADOW_ENABLED: 'TRUE',
      VITE_DIBACHEH_SEARCH_RPC_DEPLOYED: 'true',
    })).toBe(false);
  });

  test('requires both explicit deployment and shadow switches', () => {
    expect(isCatalogSearchShadowEnabled({
      VITE_DIBACHEH_SEARCH_SHADOW_ENABLED: 'true',
      VITE_DIBACHEH_SEARCH_RPC_DEPLOYED: 'true',
    })).toBe(true);
  });

  test('compares ordered stable IDs and reports counts', () => {
    expect(compareCatalogSearchIds([4, 8, 2], [4, 8, 2])).toEqual({
      matches: true, expectedCount: 3, actualCount: 3,
    });
    expect(compareCatalogSearchIds([4, 8, 2], [4, 2, 8]).matches).toBe(false);
    expect(compareCatalogSearchIds([4, 8], [4]).matches).toBe(false);
  });
});
