import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { TopRiskyAssets } from '@/components/dashboard/top-risky-assets';
import type { Asset } from '@/types';

describe('TopRiskyAssets', () => {
  it('lists assets with a risk score and hides zero-risk ones', () => {
    const assets = [
      { id: '1', hostname: 'web-01', ip_address: '10.0.0.1', risk_score: 87.4,
        vuln_critical_count: 2, vuln_high_count: 1, vuln_medium_count: 0, vuln_low_count: 0 },
      { id: '2', hostname: null, ip_address: '10.0.0.2', risk_score: 0 },
    ] as unknown as Asset[];

    render(<TopRiskyAssets assets={assets} />);

    expect(screen.getByText('web-01')).toBeInTheDocument();
    expect(screen.getByText('87')).toBeInTheDocument();
    expect(screen.getByText(/Crítico/)).toBeInTheDocument();
    expect(screen.getByText(/3 vulnerabilidades abiertas · 2 críticas/)).toBeInTheDocument();
    expect(screen.queryByText('10.0.0.2')).not.toBeInTheDocument();
    expect(screen.getByRole('link')).toHaveAttribute('href', '/assets/1');
  });

  it('shows an empty state', () => {
    render(<TopRiskyAssets assets={[]} />);
    expect(screen.getByText('Sin assets en riesgo')).toBeInTheDocument();
  });
});
