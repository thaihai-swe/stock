import { useCallback, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  fetchCorporateActionSuggestions,
  fetchData,
  fetchFundamentals,
  fetchPrices,
  fetchValuationMacro,
} from '../../utils/api.js';

export const QUERY_KEYS = {
  userData: ['app', 'userData'],
  prices: (key) => ['app', 'prices', key],
  fundamentals: (key) => ['app', 'fundamentals', key],
  macro: ['app', 'macro'],
  caSuggestions: ['app', 'caSuggestions'],
};

export function useUserDataQuery() {
  return useQuery({
    queryKey: QUERY_KEYS.userData,
    queryFn: () => fetchData(),
    staleTime: 15 * 1000,
  });
}

export function useMarketPricesQuery(symbols = []) {
  const uniqueKey = useMemo(
    () => Array.from(new Set((symbols || []).filter(Boolean).map(s => String(s).toUpperCase()))).sort().join(','),
    [symbols]
  );

  return useQuery({
    queryKey: QUERY_KEYS.prices(uniqueKey),
    queryFn: () => fetchPrices(uniqueKey.split(','), false),
    enabled: uniqueKey.length > 0,
    staleTime: 20 * 1000,
  });
}

export function useFundamentalsQuery(symbols = []) {
  const uniqueKey = useMemo(
    () => Array.from(new Set((symbols || []).filter(Boolean).map(s => String(s).toUpperCase()))).sort().join(','),
    [symbols]
  );

  return useQuery({
    queryKey: QUERY_KEYS.fundamentals(uniqueKey),
    queryFn: () => fetchFundamentals(uniqueKey.split(','), false),
    enabled: uniqueKey.length > 0,
    staleTime: 60 * 1000,
  });
}

export function useMacroSummaryQuery() {
  return useQuery({
    queryKey: QUERY_KEYS.macro,
    queryFn: () => fetchValuationMacro(),
    staleTime: 2 * 60 * 1000,
  });
}

export function useCorporateActionSuggestionsQuery(enabled = true) {
  return useQuery({
    queryKey: QUERY_KEYS.caSuggestions,
    queryFn: () => fetchCorporateActionSuggestions(),
    enabled,
    staleTime: 2 * 60 * 1000,
  });
}

export function useInvalidatePortfolioData() {
  const qc = useQueryClient();
  return useCallback(() => {
    qc.invalidateQueries({ queryKey: ['app'] });
  }, [qc]);
}
