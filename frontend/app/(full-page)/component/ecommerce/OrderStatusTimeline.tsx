'use client';

import React from 'react';
import {
  Clock,
  CheckCircle2,
  Package,
  Truck,
  CircleCheck,
  XCircle,
} from 'lucide-react';
import { OrderStatus } from '@/types/ecommerce';

interface OrderStatusTimelineProps {
  currentStatus: OrderStatus;
}

const TIMELINE_STEPS: {
  status: OrderStatus;
  label: string;
  icon: React.ElementType;
}[] = [
  { status: 'pending',    label: 'Menunggu',     icon: Clock        },
  { status: 'confirmed',  label: 'Dikonfirmasi', icon: CheckCircle2 },
  { status: 'processing', label: 'Diproses',     icon: Package      },
  { status: 'shipped',    label: 'Dikirim',      icon: Truck        },
  { status: 'completed',  label: 'Selesai',      icon: CircleCheck  },
];

const STATUS_INDEX: Record<string, number> = {
  pending: 0,
  confirmed: 1,
  processing: 2,
  shipped: 3,
  completed: 4,
};

// ── Style helpers ────────────────────────────────────────────────────────────
// Each step renders as a self-contained pill (icon + label side-by-side).
// The connector line sits between pills so labels never escape their box.

const pillStyle = (isCurrent: boolean, isCompleted: boolean): React.CSSProperties => {
  if (isCurrent) {
    return {
      background: '#fce7f3',
      border: '1.5px solid #db2777',
      color: '#9d174d',
    };
  }
  if (isCompleted) {
    return {
      background: '#fdf2f8',
      border: '1.5px solid #fbcfe8',
      color: '#be185d',
    };
  }
  return {
    background: '#f9fafb',
    border: '1.5px solid #e5e7eb',
    color: '#9ca3af',
  };
};

const iconBoxStyle = (isCurrent: boolean, isCompleted: boolean): React.CSSProperties => {
  if (isCurrent) {
    return { background: '#db2777', color: '#fff', borderRadius: 6 };
  }
  if (isCompleted) {
    return { background: '#fbcfe8', color: '#be185d', borderRadius: 6 };
  }
  return { background: '#e5e7eb', color: '#9ca3af', borderRadius: 6 };
};

// ── Component ────────────────────────────────────────────────────────────────
export const OrderStatusTimeline: React.FC<OrderStatusTimelineProps> = ({
  currentStatus,
}) => {
  const isCancelled = currentStatus === 'cancelled';

  // ── Cancelled state ───────────────────────────────────────────────────────
  if (isCancelled) {
    return (
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          background: '#fef2f2',
          border: '1.5px solid #fca5a5',
          borderRadius: 10,
          padding: '10px 14px',
        }}
      >
        <div
          style={{
            width: 36,
            height: 36,
            borderRadius: 8,
            background: '#fee2e2',
            border: '1.5px solid #f87171',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <XCircle style={{ width: 18, height: 18, color: '#dc2626' }} />
        </div>
        <div>
          <p style={{ margin: 0, fontSize: '0.8125rem', fontWeight: 700, color: '#b91c1c', lineHeight: 1.3 }}>
            Pesanan Dibatalkan
          </p>
          <p style={{ margin: '2px 0 0 0', fontSize: '0.75rem', color: '#ef4444', lineHeight: 1.4 }}>
            Pesanan ini telah dibatalkan dan tidak dapat dilanjutkan.
          </p>
        </div>
      </div>
    );
  }

  const currentIndex = STATUS_INDEX[currentStatus] ?? 0;

  return (
    <>
      {/* ── Desktop: horizontal pill stepper ─────────────────────────── */}
      <div
        className="ost-desktop"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 0,
          overflow: 'hidden',
        }}
      >
        {TIMELINE_STEPS.map((step, index) => {
          const isCompleted = index < currentIndex;
          const isCurrent   = index === currentIndex;
          const Icon         = step.icon;

          return (
            <React.Fragment key={step.status}>
              {/* Connector line before each step except the first */}
              {index > 0 && (
                <div
                  style={{
                    flex: 1,
                    height: 2,
                    minWidth: 8,
                    background: isCompleted || isCurrent ? '#f9a8d4' : '#e5e7eb',
                    flexShrink: 1,
                  }}
                />
              )}

              {/* Pill: icon + label */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '6px 10px',
                  borderRadius: 8,
                  flexShrink: 0,
                  transition: 'all 0.2s',
                  ...pillStyle(isCurrent, isCompleted),
                }}
              >
                {/* Icon box */}
                <div
                  style={{
                    width: 26,
                    height: 26,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                    ...iconBoxStyle(isCurrent, isCompleted),
                  }}
                >
                  <Icon style={{ width: 14, height: 14 }} />
                </div>
                {/* Label */}
                <span
                  style={{
                    fontSize: '0.75rem',
                    fontWeight: isCurrent ? 700 : isCompleted ? 600 : 500,
                    lineHeight: 1.2,
                    whiteSpace: 'nowrap',
                  }}
                >
                  {step.label}
                </span>
              </div>
            </React.Fragment>
          );
        })}
      </div>

      {/* ── Mobile: compact horizontal wrap (pills wrap, no overflow) ─── */}
      <div
        className="ost-mobile"
        style={{
          display: 'none',
          flexWrap: 'wrap',
          gap: 8,
        }}
      >
        {TIMELINE_STEPS.map((step, index) => {
          const isCompleted = index < currentIndex;
          const isCurrent   = index === currentIndex;
          const Icon         = step.icon;

          return (
            <div
              key={step.status}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 5,
                padding: '5px 9px',
                borderRadius: 7,
                ...pillStyle(isCurrent, isCompleted),
              }}
            >
              <div
                style={{
                  width: 22,
                  height: 22,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                  ...iconBoxStyle(isCurrent, isCompleted),
                }}
              >
                <Icon style={{ width: 12, height: 12 }} />
              </div>
              <span
                style={{
                  fontSize: '0.6875rem',
                  fontWeight: isCurrent ? 700 : isCompleted ? 600 : 500,
                  lineHeight: 1.2,
                }}
              >
                {step.label}
              </span>
            </div>
          );
        })}
      </div>

      {/* Responsive toggle — avoids Tailwind breakpoint collision */}
      <style>{`
        @media (max-width: 600px) {
          .ost-desktop { display: none !important; }
          .ost-mobile  { display: flex !important; }
        }
      `}</style>
    </>
  );
};
