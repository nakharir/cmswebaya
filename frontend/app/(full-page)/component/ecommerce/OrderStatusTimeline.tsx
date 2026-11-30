'use client';

import React from 'react';
import {
  Clock,
  CheckCircle2,
  Package,
  Truck,
  CircleCheck,
  XCircle,
  AlertTriangle,
  History,
} from 'lucide-react';
import { OrderStatus, EcommerceOrderStatusHistory } from '@/types/ecommerce';

interface OrderStatusTimelineProps {
  currentStatus: OrderStatus;
  cancelledAt?: string | null;
  cancelledBy?: 'admin' | 'customer' | string | null;
  cancellationReason?: string | null;
  cancellationNotes?: string | null;
  requiresRefund?: boolean;
  refundStatus?: string | null;
  histories?: EcommerceOrderStatusHistory[];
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

const formatDateTime = (dateString?: string | null) => {
  if (!dateString) return '-';
  try {
    const d = new Date(dateString);
    return new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(d);
  } catch {
    return dateString;
  }
};

export const OrderStatusTimeline: React.FC<OrderStatusTimelineProps> = ({
  currentStatus,
  cancelledAt,
  cancelledBy,
  cancellationReason,
  cancellationNotes,
  requiresRefund,
  refundStatus,
  histories = [],
}) => {
  const isCancelled = currentStatus === 'cancelled';

  // ── Cancelled state ───────────────────────────────────────────────────────
  if (isCancelled) {
    const cancelledByLabel =
      cancelledBy === 'admin'
        ? 'Admin'
        : cancelledBy === 'customer'
        ? 'Pelanggan'
        : cancelledBy || 'Sistem / Admin';

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: 12,
            background: '#fef2f2',
            border: '1.5px solid #fca5a5',
            borderRadius: 10,
            padding: '12px 16px',
          }}
        >
          <div
            style={{
              width: 38,
              height: 38,
              borderRadius: 8,
              background: '#fee2e2',
              border: '1.5px solid #f87171',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              marginTop: 2,
            }}
          >
            <XCircle style={{ width: 20, height: 20, color: '#dc2626' }} />
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
              <p style={{ margin: 0, fontSize: '0.875rem', fontWeight: 700, color: '#b91c1c', lineHeight: 1.3 }}>
                Pesanan Dibatalkan
              </p>
              {cancelledAt && (
                <span style={{ fontSize: '0.75rem', color: '#991b1b', fontWeight: 500 }}>
                  {formatDateTime(cancelledAt)}
                </span>
              )}
            </div>

            <div style={{ marginTop: 6, display: 'flex', flexDirection: 'column', gap: 3, fontSize: '0.8125rem' }}>
              <div>
                <span style={{ color: '#7f1d1d', fontWeight: 600 }}>Dibatalkan oleh: </span>
                <span
                  style={{
                    display: 'inline-block',
                    padding: '1px 8px',
                    borderRadius: 4,
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    backgroundColor: cancelledBy === 'customer' ? '#e0e7ff' : '#fee2e2',
                    color: cancelledBy === 'customer' ? '#3730a3' : '#991b1b',
                  }}
                >
                  {cancelledByLabel}
                </span>
              </div>

              {cancellationReason && (
                <div>
                  <span style={{ color: '#7f1d1d', fontWeight: 600 }}>Alasan: </span>
                  <span style={{ color: '#991b1b' }}>{cancellationReason}</span>
                </div>
              )}

              {cancellationNotes && (
                <div>
                  <span style={{ color: '#7f1d1d', fontWeight: 600 }}>Keterangan: </span>
                  <span style={{ color: '#991b1b', fontStyle: 'italic' }}>{cancellationNotes}</span>
                </div>
              )}
            </div>

            {requiresRefund && (
              <div
                style={{
                  marginTop: 10,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '8px 12px',
                  borderRadius: 6,
                  background: '#fffbeb',
                  border: '1px solid #fcd34d',
                  color: '#92400e',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                }}
              >
                <AlertTriangle style={{ width: 16, height: 16, color: '#d97706', flexShrink: 0 }} />
                <span>
                  Perhatian: Pembayaran telah diverifikasi sebelumnya. Diperlukan penanganan refund manual.
                  {refundStatus && refundStatus !== 'none' && ` (Status refund: ${refundStatus})`}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Status history summary if available */}
        {histories.length > 0 && (
          <div
            style={{
              padding: '8px 12px',
              borderRadius: 8,
              background: '#f9fafb',
              border: '1px solid #e5e7eb',
              fontSize: '0.75rem',
              color: '#6b7280',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600, color: '#374151', marginBottom: 4 }}>
              <History style={{ width: 14, height: 14 }} />
              <span>Riwayat Perubahan Status</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {histories.map((h, i) => (
                <div key={h.id || i} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <span>
                    Status diubah ke <strong>{h.status}</strong>
                    {h.previous_status ? ` (dari ${h.previous_status})` : ''} oleh{' '}
                    <span style={{ fontWeight: 500 }}>{h.changed_by_type}</span>
                    {h.reason ? ` - ${h.reason}` : ''}
                  </span>
                  <span style={{ fontSize: '0.7rem', color: '#9ca3af' }}>
                    {formatDateTime(h.created_at)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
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
