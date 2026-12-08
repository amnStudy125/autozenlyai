'use client';

import { useState } from 'react';

const PLANS = [
  { id: 'starter', name: 'Starter', price: 19 },
  { id: 'creator', name: 'Creator', price: 39 },
  { id: 'pro', name: 'Pro', price: 79 },
] as const;

const RATE = 0.25;

export function AffiliatesCalculator() {
  const [referrals, setReferrals] = useState(40);
  const [planId, setPlanId] = useState<(typeof PLANS)[number]['id']>('creator');

  const plan = PLANS.find((p) => p.id === planId) ?? PLANS[1];
  const monthly = Math.round(referrals * plan.price * RATE);
  const yearly = monthly * 12;

  return (
    <div className="aff-calc-grid">
      <div className="col" style={{ gap: 26, flex: '1 1 360px' }}>
        <div className="col" style={{ gap: 10 }}>
          <div className="row" style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
            <label htmlFor="aff-referrals" style={{ fontSize: 15, fontWeight: 500 }}>
              Active referred creators
            </label>
            <span className="mono" style={{ fontSize: 22, fontWeight: 600, color: '#fff' }}>
              {referrals}
            </span>
          </div>
          <input
            id="aff-referrals"
            type="range"
            min={5}
            max={250}
            step={5}
            value={referrals}
            onChange={(e) => setReferrals(Number(e.target.value))}
            className="aff-slider"
          />
          <div
            className="row mono"
            style={{ justifyContent: 'space-between', fontSize: 12, color: 'var(--dark-muted)' }}
          >
            <span>5 creators</span>
            <span>100 creators</span>
            <span>250 creators</span>
          </div>
        </div>

        <div className="col" style={{ gap: 10 }}>
          <span style={{ fontSize: 15, fontWeight: 500 }}>Average subscriber plan</span>
          <div className="row" style={{ gap: 8 }}>
            {PLANS.map((p) => {
              const on = p.id === plan.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={on}
                  className={on ? 'aff-plan-btn on' : 'aff-plan-btn'}
                  onClick={() => setPlanId(p.id)}
                >
                  <span>{p.name}</span>
                  <span className="mono">${p.price}/mo</span>
                </button>
              );
            })}
          </div>
        </div>

        <p style={{ fontSize: 13, lineHeight: 1.55, color: 'var(--dark-muted)' }}>
          Illustrative example only, based on the planned{' '}
          <strong style={{ color: '#fff' }}>25%</strong> recurring rate and draft launch prices. Not
          a promise of earnings; final terms come before launch.
        </p>
      </div>

      <div className="col aff-calc-out">
        <span className="mono" style={{ fontSize: 12, color: 'var(--accent-on-dark)' }}>
          ILLUSTRATIVE MONTHLY PAYOUT (PLANNED 25%)
        </span>
        <div className="aff-calc-num">
          ${monthly.toLocaleString('en-US')}
          <span>/mo</span>
        </div>
        <div className="aff-calc-sub">
          <span>Annual recurring run-rate</span>
          <strong className="mono">${yearly.toLocaleString('en-US')}/yr</strong>
        </div>
        <a href="#apply" className="btn-accent" style={{ justifyContent: 'center', marginTop: 8 }}>
          Join the partner waitlist →
        </a>
      </div>
    </div>
  );
}
