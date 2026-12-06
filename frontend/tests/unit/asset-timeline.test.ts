import { describe, expect, it } from 'vitest';
import { buildAssetTimeline } from '@/components/assets/asset-timeline';
import type { Scan, Vulnerability } from '@/types';

const asset = { id: 'a1', created_at: '2026-01-01T00:00:00Z' };

describe('buildAssetTimeline', () => {
  it('orders events newest first and includes detections and resolutions', () => {
    const scans = [
      { id: 's1', name: 'Puertos', status: 'completed', created_at: '2026-01-02T00:00:00Z',
        started_at: '2026-01-02T00:00:00Z', completed_at: '2026-01-02T01:00:00Z', total_vulnerabilities: 2 },
      { id: 's2', name: 'Falla', status: 'failed', created_at: '2026-01-03T00:00:00Z',
        started_at: null, completed_at: null },
    ] as unknown as Scan[];
    const vulns = [
      { id: 'v1', name: 'Log4Shell', severity: 'critical', status: 'fixed', cve_id: 'CVE-2021-44228',
        first_detected_at: '2026-01-02T01:00:00Z', created_at: '2026-01-02T01:00:00Z',
        resolved_at: '2026-01-04T00:00:00Z' },
    ] as unknown as Vulnerability[];

    const events = buildAssetTimeline(asset, scans, vulns);

    expect(events.map((e) => e.id)).toEqual([
      'vuln-resolved-v1',
      'scan-failed-s2',
      'scan-done-s1',
      'vuln-v1',
      'asset-a1',
    ]);
    expect(events.find((e) => e.id === 'vuln-v1')?.severity).toBe('critical');
  });

  it('drops events with invalid dates', () => {
    const events = buildAssetTimeline({ id: 'a2', created_at: 'not-a-date' });
    expect(events).toEqual([]);
  });
});
