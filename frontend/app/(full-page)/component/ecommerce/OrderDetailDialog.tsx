'use client';

import React, { useState, useEffect } from 'react';
import { Dialog } from 'primereact/dialog';
import { Button } from 'primereact/button';
import { Dropdown } from 'primereact/dropdown';
import { InputText } from 'primereact/inputtext';
import { InputTextarea } from 'primereact/inputtextarea';
import {
  Package,
  User,
  MapPin,
  AlertCircle,
  Truck,
  CheckCircle2,
  FileText,
  Image as ImageIcon,
  Copy,
  Check,
  CreditCard,
  Calendar,
  ExternalLink,
  ShieldCheck,
  XCircle,
  Printer,
} from 'lucide-react';
import { EcommerceOrder, EcommerceOrderItem, OrderStatus, PaymentStatus } from '@/types/ecommerce';
import { ecommerceService } from '@/app/api/ecommerce/ecommerceService';
import { formatRupiah, extractErrorMessage, getImageUrl } from '@/app/api/ecommerce/client';
import { OrderStatusTimeline } from './OrderStatusTimeline';
import { ShippingLabelDialog } from './ShippingLabelDialog';

interface OrderDetailDialogProps {
  visible: boolean;
  order: EcommerceOrder | null;
  onHide: () => void;
  onOrderUpdated: (updated: EcommerceOrder) => void;
}

const STATUS_OPTIONS: { label: string; value: OrderStatus }[] = [
  { label: 'Menunggu Konfirmasi (Pending)', value: 'pending' },
  { label: 'Dikonfirmasi (Confirmed)', value: 'confirmed' },
  { label: 'Sedang Diproses (Processing)', value: 'processing' },
  { label: 'Sedang Dikirim (Shipped)', value: 'shipped' },
  { label: 'Selesai (Completed)', value: 'completed' },
  { label: 'Dibatalkan (Cancelled)', value: 'cancelled' },
];

export const PAYMENT_STATUS_OPTIONS: { label: string; value: PaymentStatus }[] = [
  { label: 'Belum Dibayar (Unpaid)', value: 'unpaid' },
  { label: 'Menunggu Verifikasi (Waiting)', value: 'waiting_verification' },
  { label: 'Sudah Dibayar (Paid)', value: 'paid' },
  { label: 'Ditolak (Rejected)', value: 'rejected' },
];

export const ADMIN_CANCEL_REASONS: { label: string; value: string }[] = [
  { label: 'Pilih Alasan Pembatalan...', value: '' },
  { label: 'Permintaan pembatalan dari pelanggan', value: 'Permintaan pembatalan dari pelanggan' },
  { label: 'Stok produk rusak / tidak layak kirim', value: 'Stok produk rusak / tidak layak kirim' },
  { label: 'Stok fisik produk habis / selisih inventaris', value: 'Stok fisik produk habis / selisih inventaris' },
  { label: 'Kendala alamat / jangkauan pengiriman', value: 'Kendala alamat / jangkauan pengiriman' },
  { label: 'Pembayaran tidak valid / kadaluarsa', value: 'Pembayaran tidak valid / kadaluarsa' },
  { label: 'Alasan lainnya', value: 'Alasan lainnya' },
];

export const getPaymentStatusSeverity = (
  status: string
): 'warning' | 'info' | 'success' | 'danger' => {
  switch (status) {
    case 'unpaid':
      return 'warning';
    case 'waiting_verification':
      return 'info';
    case 'paid':
      return 'success';
    case 'rejected':
      return 'danger';
    default:
      return 'info';
  }
};

export const getPaymentStatusLabel = (status: string): string => {
  switch (status) {
    case 'unpaid':
      return 'Belum Dibayar';
    case 'waiting_verification':
      return 'Menunggu Verifikasi';
    case 'paid':
      return 'Sudah Dibayar';
    case 'rejected':
      return 'Ditolak';
    default:
      return status;
  }
};

export const getOrderStatusSeverity = (
  status: string
): 'warning' | 'info' | 'success' | 'danger' => {
  switch (status) {
    case 'pending':
      return 'warning';
    case 'confirmed':
    case 'processing':
    case 'shipped':
      return 'info';
    case 'completed':
      return 'success';
    case 'cancelled':
      return 'danger';
    default:
      return 'info';
  }
};

export const getOrderStatusLabel = (status: string): string => {
  switch (status) {
    case 'pending':
      return 'Menunggu';
    case 'confirmed':
      return 'Dikonfirmasi';
    case 'processing':
      return 'Diproses';
    case 'shipped':
      return 'Dikirim';
    case 'completed':
      return 'Selesai';
    case 'cancelled':
      return 'Dibatalkan';
    default:
      return status;
  }
};

type StatusSeverity = 'warning' | 'info' | 'success' | 'danger';

const STATUS_BADGE_COLORS: Record<StatusSeverity, { background: string; color: string; border: string }> = {
  warning: { background: '#fef3c7', color: '#92400e', border: '1px solid #fde68a' },
  info: { background: '#e0f2fe', color: '#075985', border: '1px solid #bae6fd' },
  success: { background: '#dcfce7', color: '#166534', border: '1px solid #bbf7d0' },
  danger: { background: '#fee2e2', color: '#991b1b', border: '1px solid #fecaca' },
};

const getStatusBadgeStyle = (severity: StatusSeverity): React.CSSProperties => ({
  ...STATUS_BADGE_COLORS[severity],
  display: 'inline-flex',
  alignItems: 'center',
  padding: '2px 8px',
  borderRadius: 6,
  fontSize: '0.6875rem',
  fontWeight: 600,
  lineHeight: 1.4,
  whiteSpace: 'nowrap',
  flexShrink: 0,
  cursor: 'default',
  userSelect: 'none',
  boxShadow: 'none',
  textDecoration: 'none',
});

const formatOrderDate = (dateString?: string) => {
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

const formatEtdDisplay = (etd?: string | null): string => {
  if (!etd || etd.trim() === '' || etd.toLowerCase() === 'null') {
    return 'Belum tersedia';
  }
  const clean = etd.trim();
  if (/hari/i.test(clean)) {
    return clean;
  }
  return `${clean} hari`;
};

export const OrderDetailDialog: React.FC<OrderDetailDialogProps> = ({
  visible,
  order,
  onHide,
  onOrderUpdated,
}) => {
  const [selectedStatus, setSelectedStatus] = useState<OrderStatus>('pending');
  const [adminNotes, setAdminNotes] = useState<string>('');
  const [isUpdating, setIsUpdating] = useState<boolean>(false);
  const [selectedPaymentStatus, setSelectedPaymentStatus] = useState<PaymentStatus>('unpaid');
  const [isUpdatingPayment, setIsUpdatingPayment] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Manual Resi (Tracking Number) State
  const [trackingNumber, setTrackingNumber] = useState<string>('');
  const [trackingError, setTrackingError] = useState<string | null>(null);
  const [trackingSuccess, setTrackingSuccess] = useState<string | null>(null);
  const [isSavingTracking, setIsSavingTracking] = useState<boolean>(false);
  const [isCopied, setIsCopied] = useState<boolean>(false);

  // Cancellation State
  const [showCancelDialog, setShowCancelDialog] = useState<boolean>(false);
  const [cancelReason, setCancelReason] = useState<string>('');
  const [cancelNotes, setCancelNotes] = useState<string>('');
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [isCancelling, setIsCancelling] = useState<boolean>(false);
  const [showShippingLabel, setShowShippingLabel] = useState<boolean>(false);

  useEffect(() => {
    if (order) {
      setSelectedStatus(order.status);
      setAdminNotes(order.notes || '');
      setSelectedPaymentStatus(order.payment_status || 'unpaid');
      setTrackingNumber(order.tracking_number || '');
      setTrackingError(null);
      setTrackingSuccess(null);
      setIsCopied(false);
      setErrorMessage(null);
      setSuccessMessage(null);
      setShowCancelDialog(false);
      setCancelReason('');
      setCancelNotes('');
      setCancelError(null);
      setShowShippingLabel(false);
    }
  }, [order]);

  if (!order) return null;

  // Handle Admin cancellation submission
  const handleConfirmCancelOrder = async () => {
    setCancelError(null);

    if (!cancelReason) {
      setCancelError('Silakan pilih salah satu alasan pembatalan.');
      return;
    }

    if (cancelReason === 'Alasan lainnya' && !cancelNotes.trim()) {
      setCancelError('Keterangan wajib diisi jika memilih opsi "Alasan lainnya".');
      return;
    }

    setIsCancelling(true);
    try {
      const updated = await ecommerceService.cancelOrder(
        order.id,
        cancelReason,
        cancelNotes.trim() || undefined
      );
      setSuccessMessage('Pesanan berhasil dibatalkan.');
      setShowCancelDialog(false);
      onOrderUpdated(updated);
    } catch (err: unknown) {
      setCancelError(extractErrorMessage(err));
    } finally {
      setIsCancelling(false);
    }
  };

  // Handle manual tracking number save (independent of status)
  const handleSaveTrackingNumber = async () => {
    setTrackingError(null);
    setTrackingSuccess(null);
    const cleaned = trackingNumber.trim();

    if (!cleaned) {
      setTrackingError('Nomor resi tidak boleh kosong.');
      return;
    }

    if (cleaned.length < 3) {
      setTrackingError('Nomor resi minimal 3 karakter.');
      return;
    }

    if (cleaned.length > 100) {
      setTrackingError('Nomor resi maksimal 100 karakter.');
      return;
    }

    const validPattern = /^[A-Za-z0-9\-_\s]+$/;
    if (!validPattern.test(cleaned)) {
      setTrackingError(
        'Nomor resi hanya boleh berisi huruf, angka, spasi, tanda hubung (-), atau garis bawah (_).'
      );
      return;
    }

    setIsSavingTracking(true);
    try {
      const updated = await ecommerceService.updateTrackingNumber(order.id, cleaned);
      setTrackingSuccess(
        order.tracking_number
          ? 'Nomor resi berhasil diperbarui.'
          : 'Nomor resi berhasil disimpan.'
      );
      setTrackingNumber(updated.tracking_number || cleaned);
      onOrderUpdated(updated);
    } catch (err: unknown) {
      setTrackingError(extractErrorMessage(err));
    } finally {
      setIsSavingTracking(false);
    }
  };

  const handleCopyTrackingNumber = () => {
    if (!order.tracking_number) return;
    navigator.clipboard.writeText(order.tracking_number);
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2000);
  };

  // Handle order status update
  const handleUpdateStatus = async () => {
    setIsUpdating(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const updated = await ecommerceService.updateOrderStatus(
        order.id,
        selectedStatus,
        adminNotes
      );
      setSuccessMessage('Status pesanan berhasil diperbarui.');
      onOrderUpdated(updated);
    } catch (err: unknown) {
      setErrorMessage(extractErrorMessage(err));
    } finally {
      setIsUpdating(false);
    }
  };

  // Handle payment status update
  const handleUpdatePaymentStatus = async () => {
    setIsUpdatingPayment(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const updated = await ecommerceService.updateOrderStatus(
        order.id,
        undefined,
        undefined,
        selectedPaymentStatus
      );
      setSuccessMessage('Status pembayaran berhasil diperbarui.');
      onOrderUpdated(updated);
    } catch (err: unknown) {
      setErrorMessage(extractErrorMessage(err));
    } finally {
      setIsUpdatingPayment(false);
    }
  };

  // ── Custom Header ──────────────────────────────────────────────────────────
  // Compact header: icon (36×36) | order-number+date | status badges + Print Label | close (auto)
  const headerElement = (
    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: '8px 12px',
        width: '100%',
        paddingRight: '0.75rem',
      }}
    >
      {/* Icon */}
      <div
        style={{
          width: 36,
          height: 36,
          borderRadius: 8,
          background: '#fdf2f8',
          border: '1px solid #fbcfe8',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: '#db2777',
          flexShrink: 0,
        }}
      >
        <Package style={{ width: 18, height: 18 }} />
      </div>

      {/* Order number + date */}
      <div style={{ minWidth: 0, flex: '1 1 180px' }}>
        <p
          style={{
            fontFamily: 'monospace',
            fontWeight: 700,
            color: '#111827',
            lineHeight: 1.25,
            fontSize: '0.9375rem',
            margin: 0,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {order.order_number}
        </p>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 4,
            color: '#9ca3af',
            fontSize: '0.6875rem',
            marginTop: 2,
          }}
        >
          <Calendar style={{ width: 11, height: 11, flexShrink: 0 }} />
          <span>{formatOrderDate(order.created_at)}</span>
        </div>
      </div>

      {/* Status badges (non-interactive) + Print Label button (rightmost before Close) */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          flexWrap: 'wrap',
          flexShrink: 0,
          marginLeft: 'auto',
        }}
      >
        <span style={getStatusBadgeStyle(getOrderStatusSeverity(order.status))}>
          {getOrderStatusLabel(order.status)}
        </span>
        <span style={getStatusBadgeStyle(getPaymentStatusSeverity(order.payment_status || 'unpaid'))}>
          {getPaymentStatusLabel(order.payment_status || 'unpaid')}
        </span>
        <button
          type="button"
          className="order-print-label-btn"
          onClick={() => setShowShippingLabel(true)}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '5px 11px',
            borderRadius: 8,
            background: '#111827',
            border: '1px solid #111827',
            color: '#ffffff',
            fontSize: '0.75rem',
            fontWeight: 600,
            cursor: 'pointer',
            lineHeight: 1.4,
            whiteSpace: 'nowrap',
            flexShrink: 0,
          }}
          title="Cetak Label Pengiriman Internal (100 × 150 mm)"
        >
          <Printer style={{ width: 13, height: 13 }} />
          <span>Cetak Label</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      <Dialog
      header={headerElement}
      visible={visible}
      style={{ width: '90vw', maxWidth: '1100px', maxHeight: '85vh' }}
      modal
      onHide={onHide}
      className="p-fluid order-detail-dialog"
      contentClassName="order-detail-content"
      contentStyle={{
        background: '#f9fafb',
        padding: '16px',
        overflowY: 'auto',
        overflowX: 'hidden',
        maxHeight: 'calc(85vh - 70px)',
      }}
    >
      {/* ── Inject scoped CSS resets to tame PrimeReact + global SCSS conflicts ── */}
      <style>{`
        /* Prevent h4 global margin bleeding into modal cards */
        .order-detail-content h4 {
          margin: 0;
          font-size: inherit;
          font-weight: inherit;
          color: inherit;
          line-height: inherit;
        }
        /* Clip the dialog header so it never causes overflow */
        .order-detail-dialog .p-dialog-header {
          padding: 12px 16px;
          overflow: hidden;
          border-bottom: 1px solid #f3f4f6;
          gap: 8px;
        }
        .order-detail-dialog .p-dialog-title {
          flex: 1;
          min-width: 0;
        }
        .order-print-label-btn {
          transition: background-color 0.15s ease;
        }
        .order-print-label-btn:hover {
          background: #1f2937 !important;
        }
        /* Prevent PrimeReact Dropdown / InputText from bursting grid */
        .order-detail-content .p-dropdown,
        .order-detail-content .p-inputtext,
        .order-detail-content .p-inputtextarea {
          max-width: 100%;
          box-sizing: border-box;
        }
        /* Prevent grid children from forcing horizontal overflow */
        .order-detail-content * {
          box-sizing: border-box;
          min-width: 0;
        }
        /* Remove PrimeReact button default min-width if it inflates layout */
        .order-detail-content .p-button {
          min-width: 0;
        }
      `}</style>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>

        {/* ── Global Alert Messages ─────────────────────────────────────────── */}
        {errorMessage && (
          <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl" style={{ fontSize: '0.75rem' }}>
            <AlertCircle style={{ width: 15, height: 15, flexShrink: 0 }} />
            <span className="font-medium">{errorMessage}</span>
          </div>
        )}
        {successMessage && (
          <div className="flex items-center gap-2 p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl" style={{ fontSize: '0.75rem' }}>
            <CheckCircle2 style={{ width: 15, height: 15, flexShrink: 0 }} />
            <span className="font-medium">{successMessage}</span>
          </div>
        )}

        {/* ── Order Status Timeline ─────────────────────────────────────────── */}
        <div className="bg-white rounded-xl border border-gray-200" style={{ padding: '12px 16px' }}>
          <OrderStatusTimeline
            currentStatus={order.status}
            cancelledAt={order.cancelled_at}
            cancelledBy={order.cancelled_by}
            cancellationReason={order.cancellation_reason}
            cancellationNotes={order.cancellation_notes}
            requiresRefund={order.requires_refund}
            refundStatus={order.refund_status}
            histories={order.status_histories}
          />
        </div>

        {/* ── Two-Column Grid 60/40 ─────────────────────────────────────────── */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'minmax(0,3fr) minmax(0,2fr)',
            gap: 16,
            alignItems: 'start',
          }}
          className="order-detail-grid"
        >
          {/* ════════════════════════════════════════════════════════════════
              LEFT COLUMN (60%): Items · Payment · Transfer Proof · Notes
              ════════════════════════════════════════════════════════════════ */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, minWidth: 0 }}>

            {/* ── Section: Item Pesanan ─────────────────────────────────────── */}
            <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
              {/* Section header */}
              <div
                className="flex items-center justify-between border-b border-gray-100"
                style={{ padding: '10px 14px', background: '#fafafa' }}
              >
                <div className="flex items-center gap-2" style={{ fontSize: '0.6875rem', fontWeight: 700, color: '#374151', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  <Package style={{ width: 14, height: 14, color: '#db2777' }} />
                  <span>Item Pesanan</span>
                  <span style={{ fontSize: '0.6875rem', fontWeight: 600, color: '#be185d', background: '#fce7f3', padding: '1px 7px', borderRadius: 99 }}>
                    {order.items?.length || 0} produk
                  </span>
                </div>
                <span style={{ fontSize: '0.6875rem', color: '#6b7280', fontWeight: 500 }}>
                  Qty: {order.items?.reduce((acc, it) => acc + (it.quantity || 1), 0) || 0}
                </span>
              </div>

              {/* Product list */}
              <div style={{ divideColor: '#f3f4f6' }}>
                {order.items && order.items.length > 0 ? (
                  order.items.map((item: EcommerceOrderItem, idx: number) => (
                    <div
                      key={item.id}
                      className="flex items-center gap-3"
                      style={{
                        padding: '10px 14px',
                        borderTop: idx > 0 ? '1px solid #f3f4f6' : undefined,
                      }}
                    >
                      {/* Thumbnail — fixed 56×56, never grows */}
                      <div
                        style={{
                          width: 56,
                          height: 56,
                          borderRadius: 10,
                          background: '#f3f4f6',
                          border: '1px solid #e5e7eb',
                          overflow: 'hidden',
                          flexShrink: 0,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        {item.image_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={getImageUrl(item.image_url)}
                            alt={item.product_name}
                            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                          />
                        ) : (
                          <Package style={{ width: 20, height: 20, color: '#f472b6' }} />
                        )}
                      </div>

                      {/* Product details */}
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <p
                          style={{
                            fontWeight: 600,
                            color: '#111827',
                            fontSize: '0.8125rem',
                            margin: 0,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {item.product_name}
                        </p>
                        <div className="flex items-center flex-wrap gap-1.5" style={{ marginTop: 3 }}>
                          {item.variant_name && (
                            <span style={{ fontSize: '0.6875rem', fontWeight: 500, color: '#be185d', background: '#fdf2f8', padding: '1px 6px', borderRadius: 4, border: '1px solid #fbcfe8' }}>
                              {item.variant_name}
                            </span>
                          )}
                          {item.sku && (
                            <span style={{ fontSize: '0.6875rem', fontFamily: 'monospace', color: '#9ca3af' }}>
                              {item.sku}
                            </span>
                          )}
                        </div>
                        <p style={{ fontSize: '0.75rem', color: '#6b7280', margin: '3px 0 0 0' }}>
                          {formatRupiah(item.unit_price)}{' '}
                          <strong style={{ color: '#374151' }}>× {item.quantity}</strong>
                        </p>
                      </div>

                      {/* Subtotal */}
                      <div style={{ flexShrink: 0, textAlign: 'right' }}>
                        <span style={{ fontFamily: 'monospace', fontWeight: 700, fontSize: '0.8125rem', color: '#111827' }}>
                          {formatRupiah(item.subtotal)}
                        </span>
                      </div>
                    </div>
                  ))
                ) : (
                  <div style={{ padding: 24, textAlign: 'center', fontSize: '0.75rem', color: '#6b7280' }}>
                    Tidak ada item dalam pesanan ini.
                  </div>
                )}
              </div>
            </div>

            {/* ── Section: Informasi Pembayaran ────────────────────────────── */}
            <div className="bg-white border border-gray-200 rounded-xl" style={{ padding: '16px 18px' }}>
              {/* Header */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 12,
                  paddingBottom: 14,
                  marginBottom: 16,
                  borderBottom: '1px solid #f3f4f6',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    color: '#374151',
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    minWidth: 0,
                  }}
                >
                  <CreditCard style={{ width: 14, height: 14, color: '#db2777', flexShrink: 0 }} />
                  <span>Informasi Pembayaran</span>
                </div>
                <span style={getStatusBadgeStyle(getPaymentStatusSeverity(order.payment_status || 'unpaid'))}>
                  {getPaymentStatusLabel(order.payment_status || 'unpaid')}
                </span>
              </div>

              {/* Payment method */}
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                  fontSize: '0.8125rem',
                  background: '#f9fafb',
                  border: '1px solid #e5e7eb',
                  borderRadius: 8,
                  padding: '10px 12px',
                  marginBottom: 16,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    flexWrap: 'wrap',
                  }}
                >
                  <span style={{ color: '#6b7280' }}>Metode Pembayaran</span>
                  <span style={{ fontWeight: 700, color: '#111827', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                    {(() => {
                      const code = order.payment_method?.toUpperCase();
                      if (code === 'BRI') return 'Transfer Bank BRI (BRI)';
                      if (code === 'SEABANK') return 'Transfer SeaBank (SEABANK)';
                      if (code === 'BCA') return 'Transfer Bank BCA (BCA)';
                      return order.payment_method?.replace('_', ' ') || 'Transfer Bank (Manual)';
                    })()}
                  </span>
                </div>
                {order.payment_details && (
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 4,
                      paddingTop: 8,
                      borderTop: '1px solid #e5e7eb',
                      fontSize: '0.75rem',
                      color: '#4b5563',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                      <span>Rekening Tujuan</span>
                      <span style={{ fontWeight: 600, color: '#111827', fontFamily: 'monospace' }}>
                        {order.payment_details.bank_name} · {order.payment_details.account_number}
                      </span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                      <span>Atas Nama</span>
                      <span style={{ fontWeight: 600, color: '#111827' }}>
                        {order.payment_details.account_holder}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Pricing breakdown — balanced spacing */}
              <div style={{ fontSize: '0.8125rem', color: '#4b5563', display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                  <span>Subtotal Produk</span>
                  <span style={{ fontFamily: 'monospace', fontWeight: 500, color: '#111827', fontSize: '0.875rem', whiteSpace: 'nowrap' }}>
                    {formatRupiah(order.subtotal)}
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                  <span>Ongkos Kirim ({order.shipping_courier || order.shipping_method || 'Kurir'})</span>
                  <span style={{ fontFamily: 'monospace', fontWeight: 500, color: '#111827', fontSize: '0.875rem', whiteSpace: 'nowrap' }}>
                    {order.shipping_cost > 0 ? formatRupiah(order.shipping_cost) : 'Rp 0'}
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, color: '#9ca3af' }}>
                  <span>Diskon</span>
                  <span style={{ fontFamily: 'monospace', fontSize: '0.875rem', whiteSpace: 'nowrap' }}>Rp 0</span>
                </div>

                {/* Total — prominent separator + larger font */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    paddingTop: 14,
                    marginTop: 4,
                    borderTop: '2px solid #f3f4f6',
                  }}
                >
                  <span style={{ fontWeight: 700, fontSize: '0.875rem', color: '#111827' }}>Total Pembayaran</span>
                  <span style={{ fontFamily: 'monospace', fontWeight: 800, fontSize: '1.125rem', color: '#db2777', whiteSpace: 'nowrap' }}>
                    {formatRupiah(order.total)}
                  </span>
                </div>
              </div>

              {/* Transfer proof — extra top spacing */}
              {order.transfer_proof_url && (
                <div style={{ marginTop: 16, paddingTop: 16, borderTop: '1px solid #f3f4f6' }}>
                  <div className="flex items-center justify-between" style={{ marginBottom: 10 }}>
                    <span className="flex items-center gap-1.5" style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#1d4ed8' }}>
                      <ImageIcon style={{ width: 14, height: 14, color: '#2563eb' }} />
                      Bukti Transfer Pelanggan
                    </span>
                    <a
                      href={order.transfer_proof_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 hover:underline"
                      style={{ fontSize: '0.75rem', color: '#2563eb' }}
                    >
                      Buka Penuh <ExternalLink style={{ width: 12, height: 12 }} />
                    </a>
                  </div>
                  {/* Image container — never wider than parent, max 220px tall */}
                  <div
                    style={{
                      background: '#eff6ff',
                      border: '1px solid #bfdbfe',
                      borderRadius: 10,
                      padding: 8,
                      display: 'flex',
                      justifyContent: 'center',
                      overflow: 'hidden',
                    }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={order.transfer_proof_url}
                      alt="Bukti transfer pelanggan"
                      style={{
                        maxWidth: '100%',
                        maxHeight: 220,
                        width: 'auto',
                        height: 'auto',
                        objectFit: 'contain',
                        borderRadius: 6,
                        border: '1px solid #bfdbfe',
                        display: 'block',
                      }}
                    />
                  </div>
                </div>
              )}

              {/* Update payment status */}
              <div style={{ marginTop: 16, paddingTop: 16, borderTop: '1px solid #f3f4f6' }}>
                <label style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#374151', display: 'block', marginBottom: 8 }}>
                  Verifikasi / Ubah Status Pembayaran
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) auto', gap: 8, alignItems: 'center' }}>
                  <Dropdown
                    value={selectedPaymentStatus}
                    options={PAYMENT_STATUS_OPTIONS}
                    onChange={(e) => setSelectedPaymentStatus(e.value)}
                    placeholder="Pilih Status Pembayaran"
                    className="w-full"
                    style={{ fontSize: '0.8125rem' }}
                  />
                  {/* Green solid button — overrides PrimeReact outlined via inline style */}
                  <button
                    type="button"
                    onClick={handleUpdatePaymentStatus}
                    disabled={isUpdatingPayment || selectedPaymentStatus === (order.payment_status || 'unpaid')}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 6,
                      height: 40,
                      padding: '0 16px',
                      borderRadius: 8,
                      fontSize: '0.8125rem',
                      fontWeight: 600,
                      whiteSpace: 'nowrap',
                      flexShrink: 0,
                      cursor:
                        isUpdatingPayment || selectedPaymentStatus === (order.payment_status || 'unpaid')
                          ? 'not-allowed'
                          : 'pointer',
                      background:
                        isUpdatingPayment || selectedPaymentStatus === (order.payment_status || 'unpaid')
                          ? '#bbf7d0'
                          : '#16a34a',
                      color:
                        isUpdatingPayment || selectedPaymentStatus === (order.payment_status || 'unpaid')
                          ? '#15803d'
                          : '#ffffff',
                      border:
                        isUpdatingPayment || selectedPaymentStatus === (order.payment_status || 'unpaid')
                          ? '1.5px solid #86efac'
                          : '1.5px solid #15803d',
                      opacity:
                        isUpdatingPayment || selectedPaymentStatus === (order.payment_status || 'unpaid')
                          ? 0.7
                          : 1,
                      transition: 'background 0.15s, opacity 0.15s',
                    }}
                  >
                    {isUpdatingPayment ? (
                      <>
                        <i className="pi pi-spin pi-spinner" style={{ fontSize: '0.75rem' }} />
                        <span>Menyimpan...</span>
                      </>
                    ) : (
                      <>
                        <i className="pi pi-check" style={{ fontSize: '0.75rem' }} />
                        <span>Perbarui</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* ── Section: Catatan Pelanggan ────────────────────────────────── */}
            {order.notes && (
              <div
                className="flex gap-2 items-start rounded-xl border border-amber-200"
                style={{ padding: '12px 14px', background: '#fffbeb' }}
              >
                <FileText style={{ width: 14, height: 14, color: '#b45309', flexShrink: 0, marginTop: 1 }} />
                <div>
                  <p style={{ fontSize: '0.6875rem', fontWeight: 700, color: '#78350f', margin: '0 0 4px 0', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    Catatan Pelanggan
                  </p>
                  <p style={{ fontSize: '0.75rem', color: '#451a03', fontStyle: 'italic', lineHeight: 1.5, margin: 0 }}>
                    &ldquo;{order.notes}&rdquo;
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* ════════════════════════════════════════════════════════════════
              RIGHT COLUMN (40%): Customer · Address · Shipping · Status Mgmt
              ════════════════════════════════════════════════════════════════ */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, minWidth: 0 }}>

            {/* ── Section: Informasi Pelanggan & Alamat ─────────────────────── */}
            <div className="bg-white border border-gray-200 rounded-xl" style={{ padding: '14px' }}>
              <div className="flex items-center gap-2" style={{ paddingBottom: 10, marginBottom: 10, borderBottom: '1px solid #f3f4f6', fontSize: '0.75rem', fontWeight: 700, color: '#374151', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                <User style={{ width: 14, height: 14, color: '#db2777' }} />
                <span>Informasi Pelanggan</span>
              </div>

              {/* Customer name */}
              <div style={{ marginBottom: 10 }}>
                <span style={{ fontSize: '0.6875rem', color: '#9ca3af', display: 'block', marginBottom: 2 }}>Nama Pelanggan</span>
                <span style={{ fontWeight: 600, color: '#111827', fontSize: '0.9375rem' }}>
                  {order.customer?.name || order.shipping_name}
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <div>
                  <span style={{ fontSize: '0.6875rem', color: '#9ca3af', display: 'block', marginBottom: 2 }}>Email</span>
                  <span style={{ color: '#374151', fontSize: '0.8125rem', overflow: 'hidden', textOverflow: 'ellipsis', display: 'block', whiteSpace: 'nowrap' }}>
                    {order.customer?.email || '-'}
                  </span>
                </div>
                <div>
                  <span style={{ fontSize: '0.6875rem', color: '#9ca3af', display: 'block', marginBottom: 2 }}>WhatsApp / Telepon</span>
                  <span style={{ fontFamily: 'monospace', fontWeight: 500, color: '#111827', fontSize: '0.8125rem' }}>
                    {order.shipping_whatsapp || order.customer?.phone || '-'}
                  </span>
                </div>
              </div>

              {/* Shipping address */}
              <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid #f3f4f6' }}>
                <div className="flex items-center gap-1.5" style={{ fontSize: '0.6875rem', fontWeight: 600, color: '#4b5563', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 8 }}>
                  <MapPin style={{ width: 12, height: 12, color: '#db2777' }} />
                  <span>Alamat Pengiriman</span>
                </div>
                <div style={{ background: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: 8, padding: '10px 12px', fontSize: '0.8125rem', color: '#374151', lineHeight: 1.6 }}>
                  <p style={{ fontWeight: 600, color: '#111827', margin: '0 0 4px 0' }}>
                    {order.shipping_name}
                    {order.shipping_whatsapp ? ` (${order.shipping_whatsapp})` : ''}
                  </p>
                  <p style={{ margin: '0 0 2px 0' }}>{order.shipping_address}</p>
                  <p style={{ margin: '0 0 2px 0' }}>
                    {[order.shipping_kecamatan, order.shipping_city, order.shipping_province]
                      .filter(Boolean)
                      .join(', ')}
                  </p>
                  <p style={{ margin: 0 }}>
                    <span style={{ color: '#6b7280' }}>Kode Pos: </span>
                    <span style={{ fontFamily: 'monospace', fontWeight: 600, color: '#111827' }}>
                      {order.shipping_postal_code || order.shipping_address_snapshot?.postal_code || '-'}
                    </span>
                  </p>
                </div>
              </div>
            </div>

            {/* ── Section: Informasi & Resi Pengiriman ─────────────────────── */}
            <div className="bg-white border border-gray-200 rounded-xl" style={{ padding: '14px' }}>
              <div className="flex items-center justify-between" style={{ paddingBottom: 10, marginBottom: 10, borderBottom: '1px solid #f3f4f6' }}>
                <div className="flex items-center gap-2" style={{ fontSize: '0.75rem', fontWeight: 700, color: '#374151', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  <Truck style={{ width: 14, height: 14, color: '#db2777' }} />
                  <span>Informasi & Resi Pengiriman</span>
                </div>
                {order.tracking_number && (
                  <span style={{ fontSize: '0.625rem', fontWeight: 700, color: '#be185d', background: '#fdf2f8', border: '1px solid #fbcfe8', padding: '2px 8px', borderRadius: 99 }}>
                    Resi Aktif
                  </span>
                )}
              </div>

              {/* Courier / Service / ETD */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 10 }}>
                <div style={{ background: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: 8, padding: '8px 10px' }}>
                  <span style={{ fontSize: '0.625rem', color: '#9ca3af', textTransform: 'uppercase', display: 'block', marginBottom: 2 }}>Ekspedisi</span>
                  <span style={{ fontWeight: 700, color: '#111827', fontSize: '0.75rem', textTransform: 'uppercase' }}>
                    {order.shipping_courier || order.shipping_method || 'Ekspedisi'}
                  </span>
                </div>
                <div style={{ background: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: 8, padding: '8px 10px', minWidth: 0 }}>
                  <span style={{ fontSize: '0.625rem', color: '#9ca3af', textTransform: 'uppercase', display: 'block', marginBottom: 2 }}>Layanan</span>
                  <span style={{ fontWeight: 600, color: '#111827', fontSize: '0.75rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', display: 'block' }}>
                    {order.shipping_service || 'Reguler'}
                  </span>
                </div>
                <div style={{ gridColumn: '1/-1', background: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: 8, padding: '8px 10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.75rem', color: '#6b7280' }}>Estimasi Tiba</span>
                  <span style={{ fontWeight: 600, color: '#be185d', fontSize: '0.75rem' }}>
                    {formatEtdDisplay(order.shipping_etd)}
                  </span>
                </div>
              </div>

              {/* Resi alerts */}
              {trackingError && (
                <div className="flex items-center gap-2 rounded-lg border border-red-200" style={{ background: '#fef2f2', padding: '8px 10px', marginBottom: 8, fontSize: '0.75rem', color: '#b91c1c' }}>
                  <AlertCircle style={{ width: 13, height: 13, flexShrink: 0 }} />
                  <span>{trackingError}</span>
                </div>
              )}
              {trackingSuccess && (
                <div className="flex items-center gap-2 rounded-lg border border-emerald-200" style={{ background: '#ecfdf5', padding: '8px 10px', marginBottom: 8, fontSize: '0.75rem', color: '#065f46' }}>
                  <CheckCircle2 style={{ width: 13, height: 13, flexShrink: 0 }} />
                  <span>{trackingSuccess}</span>
                </div>
              )}

              {/* Saved tracking number + copy button */}
              {order.tracking_number && (
                <div
                  className="flex items-center justify-between rounded-xl border border-pink-200"
                  style={{ background: '#fdf2f8', padding: '10px 12px', marginBottom: 10 }}
                >
                  <div>
                    <span style={{ fontSize: '0.625rem', fontWeight: 700, color: '#9d174d', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'block', marginBottom: 2 }}>
                      Nomor Resi Tersimpan
                    </span>
                    <span style={{ fontFamily: 'monospace', fontWeight: 700, fontSize: '0.875rem', color: '#111827' }}>
                      {order.tracking_number}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyTrackingNumber}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '5px 10px', borderRadius: 8, background: '#fff', border: '1px solid #fbcfe8', fontSize: '0.75rem', fontWeight: 600, color: '#be185d', cursor: 'pointer', flexShrink: 0 }}
                    title="Salin nomor resi"
                  >
                    {isCopied ? (
                      <>
                        <Check style={{ width: 13, height: 13, color: '#059669' }} />
                        <span style={{ color: '#059669' }}>Tersalin</span>
                      </>
                    ) : (
                      <>
                        <Copy style={{ width: 13, height: 13 }} />
                        <span>Salin</span>
                      </>
                    )}
                  </button>
                </div>
              )}

              {/* Input / Edit Resi */}
              <div>
                <label style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#374151', display: 'block', marginBottom: 8 }}>
                  {order.tracking_number ? 'Edit Nomor Resi' : 'Input Nomor Resi Manual'}
                </label>
                {/* Flex row: input fills remaining space, button fixed 115px */}
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <InputText
                    value={trackingNumber}
                    onChange={(e) => {
                      setTrackingNumber(e.target.value);
                      if (trackingError) setTrackingError(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleSaveTrackingNumber();
                      }
                    }}
                    placeholder="Contoh: SOCAG0123456789"
                    style={{
                      flex: 1,
                      minWidth: 0,
                      fontSize: '0.8125rem',
                      fontFamily: 'monospace',
                      height: 40,
                    }}
                  />
                  <Button
                    label={isSavingTracking ? 'Menyimpan...' : order.tracking_number ? 'Perbarui' : 'Simpan'}
                    icon={isSavingTracking ? 'pi pi-spin pi-spinner' : 'pi pi-check'}
                    onClick={handleSaveTrackingNumber}
                    disabled={
                      isSavingTracking ||
                      !trackingNumber.trim() ||
                      trackingNumber.trim() === (order.tracking_number || '').trim()
                    }
                    style={{
                      background: '#db2777',
                      border: 'none',
                      fontSize: '0.8125rem',
                      height: 40,
                      width: 115,
                      flexShrink: 0,
                      fontWeight: 600,
                      whiteSpace: 'nowrap',
                      justifyContent: 'center',
                    }}
                  />
                </div>
                <p style={{ fontSize: '0.6875rem', color: '#9ca3af', marginTop: 6, lineHeight: 1.4 }}>
                  Penyimpanan resi mandiri, tidak mempengaruhi status pesanan.
                </p>
              </div>
            </div>

            {/* ── Section: Pengelolaan Status Pesanan ──────────────────────── */}
            <div className="bg-white border border-gray-200 rounded-xl" style={{ padding: '14px' }}>
              <div className="flex items-center gap-2" style={{ paddingBottom: 10, marginBottom: 10, borderBottom: '1px solid #f3f4f6', fontSize: '0.75rem', fontWeight: 700, color: '#374151', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                <ShieldCheck style={{ width: 14, height: 14, color: '#db2777' }} />
                <span>Pengelolaan Status Pesanan</span>
              </div>

              {order.status === 'cancelled' ? (
                <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 10, padding: 12 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#b91c1c', fontWeight: 700, fontSize: '0.8125rem', marginBottom: 4 }}>
                    <XCircle style={{ width: 16, height: 16 }} />
                    <span>Pesanan Telah Dibatalkan</span>
                  </div>
                  <p style={{ margin: 0, fontSize: '0.75rem', color: '#991b1b', lineHeight: 1.4 }}>
                    Pesanan ini berstatus <strong>Dibatalkan</strong> oleh{' '}
                    <span style={{ fontWeight: 600 }}>
                      {order.cancelled_by === 'customer' ? 'Pelanggan' : 'Admin'}
                    </span>
                    {order.cancelled_at ? ` pada ${formatOrderDate(order.cancelled_at)}` : ''}.
                  </p>
                  {order.cancellation_reason && (
                    <p style={{ margin: '6px 0 0 0', fontSize: '0.75rem', color: '#7f1d1d' }}>
                      <strong>Alasan:</strong> {order.cancellation_reason}
                    </p>
                  )}
                  {order.cancellation_notes && (
                    <p style={{ margin: '3px 0 0 0', fontSize: '0.75rem', color: '#7f1d1d', fontStyle: 'italic' }}>
                      <strong>Keterangan:</strong> {order.cancellation_notes}
                    </p>
                  )}
                  {order.requires_refund && (
                    <div style={{ marginTop: 8, padding: '6px 10px', background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 6, fontSize: '0.75rem', color: '#92400e', fontWeight: 600 }}>
                      ⚠️ Memerlukan penanganan refund (pembayaran sudah terverifikasi sebelumnya).
                    </div>
                  )}
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div>
                    <label style={{ fontSize: '0.8125rem', fontWeight: 500, color: '#374151', display: 'block', marginBottom: 6 }}>
                      Status Pesanan Saat Ini
                    </label>
                    <Dropdown
                      value={selectedStatus}
                      options={STATUS_OPTIONS.filter((opt) => opt.value !== 'cancelled')}
                      onChange={(e) => setSelectedStatus(e.value)}
                      placeholder="Pilih Status"
                      className="w-full"
                      style={{ fontSize: '0.8125rem' }}
                    />
                  </div>

                  <div>
                    <label style={{ fontSize: '0.8125rem', fontWeight: 500, color: '#374151', display: 'block', marginBottom: 6 }}>
                      Catatan Internal Admin (Opsional)
                    </label>
                    <InputTextarea
                      rows={2}
                      value={adminNotes}
                      onChange={(e) => setAdminNotes(e.target.value)}
                      placeholder="Tambahkan catatan tindak lanjut pesanan..."
                      className="w-full"
                      style={{ fontSize: '0.8125rem', resize: 'none' }}
                    />
                  </div>

                  <Button
                    label={isUpdating ? 'Menyimpan Status...' : 'Simpan Status Pesanan'}
                    icon={isUpdating ? 'pi pi-spin pi-spinner' : 'pi pi-check-circle'}
                    onClick={handleUpdateStatus}
                    disabled={isUpdating || (selectedStatus === order.status && adminNotes === (order.notes || ''))}
                    style={{ background: '#db2777', border: 'none', fontSize: '0.8125rem', height: 40, fontWeight: 600, width: '100%' }}
                  />

                  {/* Batalkan Pesanan Button for Admin */}
                  {!['shipped', 'completed', 'cancelled'].includes(order.status) ? (
                    <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid #fee2e2' }}>
                      <Button
                        type="button"
                        label="Batalkan Pesanan"
                        icon="pi pi-times-circle"
                        onClick={() => {
                          setCancelReason('');
                          setCancelNotes('');
                          setCancelError(null);
                          setShowCancelDialog(true);
                        }}
                        className="p-button-danger p-button-outlined"
                        style={{ width: '100%', height: 38, fontSize: '0.8125rem', fontWeight: 600 }}
                      />
                    </div>
                  ) : order.status === 'shipped' ? (
                    <div style={{ marginTop: 6, padding: '8px 10px', background: '#fffbeb', border: '1px solid #fef3c7', borderRadius: 8, fontSize: '0.75rem', color: '#b45309' }}>
                      Pesanan sudah dikirim dan tidak dapat dibatalkan melalui mekanisme biasa.
                    </div>
                  ) : order.status === 'completed' ? (
                    <div style={{ marginTop: 6, padding: '8px 10px', background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 8, fontSize: '0.75rem', color: '#15803d' }}>
                      Pesanan telah selesai dan tidak dapat dibatalkan.
                    </div>
                  ) : null}
                </div>
              )}
            </div>

          </div>
        </div>
      </div>

      {/* Responsive: stack columns on tablet/mobile */}
      <style>{`
        @media (max-width: 768px) {
          .order-detail-grid {
            grid-template-columns: minmax(0, 1fr) !important;
          }
        }
      `}</style>
    </Dialog>

    {/* ── Cancel Order Confirmation Dialog ─────────────────────────────────── */}
    <Dialog
      header={
        <div className="flex items-center gap-2 text-red-600 font-bold text-base">
          <XCircle className="w-5 h-5 text-red-600" />
          <span>Konfirmasi Pembatalan Pesanan</span>
        </div>
      }
      visible={showCancelDialog}
      style={{ width: '90vw', maxWidth: '520px' }}
      onHide={() => {
        if (!isCancelling) setShowCancelDialog(false);
      }}
      footer={
        <div className="flex items-center justify-end gap-2 pt-2">
          <Button
            type="button"
            label="Batal"
            icon="pi pi-times"
            className="p-button-text p-button-secondary text-xs"
            onClick={() => setShowCancelDialog(false)}
            disabled={isCancelling}
          />
          <Button
            type="button"
            label={isCancelling ? 'Membatalkan...' : 'Konfirmasi Batalkan Pesanan'}
            icon={isCancelling ? 'pi pi-spin pi-spinner' : 'pi pi-check'}
            className="p-button-danger text-xs font-semibold"
            onClick={handleConfirmCancelOrder}
            disabled={isCancelling}
          />
        </div>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14, paddingTop: 4 }}>
        {/* Order Info Summary */}
        <div className="bg-gray-50 border border-gray-200 rounded-xl p-3 space-y-1.5 text-xs">
          <div className="flex justify-between">
            <span className="text-gray-500">Nomor Pesanan:</span>
            <span className="font-mono font-bold text-gray-800">{order.order_number}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-500">Pelanggan:</span>
            <span className="font-semibold text-gray-800">{order.customer?.name || order.shipping_name}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-500">Total Tagihan:</span>
            <span className="font-bold text-pink-600">{formatRupiah(order.total)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-500">Status Saat Ini:</span>
            <span className="font-medium text-gray-700">{getOrderStatusLabel(order.status)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-500">Status Pembayaran:</span>
            <span className="font-medium text-gray-700">{getPaymentStatusLabel(order.payment_status)}</span>
          </div>
        </div>

        {/* Refund Notice if Paid */}
        {order.payment_status === 'paid' && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-800 flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-amber-900">Perhatian Refund</p>
              <p className="mt-0.5 text-amber-700">
                Pesanan ini berstatus <strong>Sudah Dibayar</strong>. Pembatalan akan otomatis mengembalikan stok produk ke sistem dan mencatat kebutuhan penanganan refund manual. Sistem tidak memproses pengembalian dana otomatis ke rekening bank pelanggan.
              </p>
            </div>
          </div>
        )}

        {/* Error Message */}
        {cancelError && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-xs text-red-700 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            <span>{cancelError}</span>
          </div>
        )}

        {/* Form */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div>
            <label style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#374151', display: 'block', marginBottom: 4 }}>
              Alasan Pembatalan <span style={{ color: '#ef4444' }}>*</span>
            </label>
            <Dropdown
              value={cancelReason}
              options={ADMIN_CANCEL_REASONS}
              onChange={(e) => {
                setCancelReason(e.value);
                setCancelError(null);
              }}
              placeholder="Pilih Alasan Pembatalan"
              className="w-full text-xs"
            />
          </div>

          <div>
            <label style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#374151', display: 'block', marginBottom: 4 }}>
              Keterangan Tambahan {cancelReason === 'Alasan lainnya' ? <span style={{ color: '#ef4444' }}>* (Wajib diisi)</span> : <span style={{ color: '#9ca3af', fontWeight: 400 }}>(Opsional)</span>}
            </label>
            <InputTextarea
              rows={3}
              value={cancelNotes}
              onChange={(e) => {
                setCancelNotes(e.target.value);
                setCancelError(null);
              }}
              placeholder={cancelReason === 'Alasan lainnya' ? 'Wajib menuliskan alasan detail pembatalan pesanan...' : 'Catatan opsional mengenai pembatalan pesanan...'}
              className="w-full text-xs"
              style={{ resize: 'none' }}
            />
          </div>
        </div>
      </div>
    </Dialog>

    <ShippingLabelDialog
      visible={showShippingLabel}
      order={order}
      onHide={() => setShowShippingLabel(false)}
    />
  </>
  );
};
