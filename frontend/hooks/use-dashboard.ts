'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

export function useDashboardStats() {
  return useQuery({
    queryKey: ['dashboard', 'stats'],
    queryFn: () => api.getDashboardStats(),
  });
}

export function useRecentScans() {
  return useQuery({
    queryKey: ['dashboard', 'recent-scans'],
    queryFn: () => api.getRecentScans(),
  });
}

export function useRecentAssets() {
  return useQuery({
    queryKey: ['dashboard', 'recent-assets'],
    queryFn: () => api.getRecentAssets(),
  });
}

export function useVulnerabilityTrend() {
  return useQuery({
    queryKey: ['dashboard', 'vulnerability-trend'],
    queryFn: () => api.getVulnerabilityTrend(),
  });
}

/**
 * Hook for fetching top vulnerabilities for dashboard
 * Fetches critical and high severity vulnerabilities, sorted by severity
 */
export function useTopVulnerabilities(limit: number = 5) {
  return useQuery({
    queryKey: ['dashboard', 'top-vulnerabilities', limit],
    queryFn: async () => {
      const [critical, high] = await Promise.all([
        api.getVulnerabilities({ severity: 'critical', status: 'open', limit }),
        api.getVulnerabilities({ severity: 'high', status: 'open', limit }),
      ]);
      return [...critical.items, ...high.items].slice(0, limit);
    },
    staleTime: 5 * 60 * 1000, // 5 minutes
  });
}

export function useTopRiskyAssets(limit: number = 5) {
  return useQuery({
    queryKey: ['dashboard', 'top-risky-assets', limit],
    queryFn: () => api.getTopRiskyAssets(limit),
  });
}

export function usePortsDistribution(limit: number = 10) {
  return useQuery({
    queryKey: ['dashboard', 'ports-distribution', limit],
    queryFn: () => api.getPortsDistribution(limit),
  });
}
