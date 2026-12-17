'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Dialog } from 'primereact/dialog';
import { Button } from 'primereact/button';
import { Printer } from 'lucide-react';
import { EcommerceOrder } from '@/types/ecommerce';
import { BRANDING_ASSETS } from '@/layout/branding';

interface ShippingLabelDialogProps {
  visible: boolean;
  order: EcommerceOrder | null;
  onHide: () => void;
}

const formatLabelDate = (dateString?: string): string => {
  if (!dateString) return '-';
  try {
    const d = new Date(dateString);
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(d);
  } catch {
    return dateString;
  }
};

const computeOrderWeight = (
  order: EcommerceOrder
): { totalGrams: number; isComplete: boolean } => {
  if (order.items && order.items.length > 0) {
    let totalGrams = 0;
    let isComplete = true;

    for (const item of order.items) {
      const unitWeight =
        typeof item.weight === 'number' && item.weight > 0 ? item.weight : null;
      if (unitWeight === null) {
        isComplete = false;
      } else {
        totalGrams += unitWeight * Math.max(1, item.quantity || 1);
      }
    }

    if (order.is_weight_complete === false) {
      isComplete = false;
    }

    return { totalGrams, isComplete };
  }

  const fallbackTotal =
    typeof order.total_weight === 'number' && order.total_weight > 0 ? order.total_weight : 0;
  const isComplete =
    order.is_weight_complete !== undefined ? order.is_weight_complete : fallbackTotal > 0;

  return { totalGrams: fallbackTotal, isComplete };
};

interface LabelContentProps {
  order: EcommerceOrder;
}

const ShippingLabelContent: React.FC<LabelContentProps> = ({ order }) => {
  const snapshot = order.shipping_address_snapshot as Record<string, unknown> | undefined;
  const orderRecord = order as unknown as Record<string, unknown>;

  const recipientName =
    (typeof snapshot?.recipient_name === 'string' && snapshot.recipient_name.trim()) ||
    order.shipping_name ||
    '-';

  const recipientPhone =
    (typeof snapshot?.whatsapp === 'string' && snapshot.whatsapp.trim()) ||
    order.shipping_whatsapp ||
    '-';

  const addressLine =
    (typeof snapshot?.address === 'string' && snapshot.address.trim()) ||
    order.shipping_address ||
    '-';

  const village =
    (typeof orderRecord.shipping_kelurahan === 'string' && orderRecord.shipping_kelurahan.trim()) ||
    (typeof orderRecord.shipping_village === 'string' && orderRecord.shipping_village.trim()) ||
    (typeof snapshot?.village === 'string' && snapshot.village.trim()) ||
    (typeof snapshot?.kelurahan === 'string' && snapshot.kelurahan.trim()) ||
    '';

  const district =
    (typeof snapshot?.district === 'string' && snapshot.district.trim()) ||
    order.shipping_kecamatan ||
    '';

  const city =
    (typeof snapshot?.city === 'string' && snapshot.city.trim()) ||
    order.shipping_city ||
    '';

  const province =
    (typeof snapshot?.province === 'string' && snapshot.province.trim()) ||
    order.shipping_province ||
    '';

  const postalCode =
    (typeof snapshot?.postal_code === 'string' && snapshot.postal_code.trim()) ||
    order.shipping_postal_code ||
    '-';

  const shippingNotes = order.notes?.trim() || '';
  const { totalGrams, isComplete } = computeOrderWeight(order);

  return (
    <div className="krezoema-shipping-label">
      {/* ── Top: Brand Identity & Order Metadata ── */}
      <div className="kzl-header">
        <div className="kzl-brand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={BRANDING_ASSETS.logo}
            alt="KREZOEMA"
            className="kzl-logo"
          />
          <div className="kzl-brand-text">
            <div className="kzl-brand-name">KREZOEMA</div>
            <div className="kzl-brand-sub">LABEL PENGIRIMAN INTERNAL</div>
          </div>
        </div>
        <div className="kzl-order-meta">
          <div className="kzl-meta-label">ORDER ID</div>
          <div className="kzl-order-number">{order.order_number}</div>
          <div className="kzl-order-date">Tgl: {formatLabelDate(order.created_at)}</div>
        </div>
      </div>

      {/* ── Main: Recipient & Shipping Address (Most Prominent) ── */}
      <div className="kzl-recipient-box">
        <div className="kzl-section-title">KEPADA / PENERIMA</div>

        <div className="kzl-recipient-name">{recipientName}</div>
        <div className="kzl-recipient-phone">Telp / WA: {recipientPhone}</div>

        <div className="kzl-divider" />

        <div className="kzl-address-label">ALAMAT PENGIRIMAN</div>
        <div className="kzl-address-street">{addressLine}</div>

        <div className="kzl-address-region">
          {village && (
            <div className="kzl-region-line">
              <span className="kzl-region-key">Kel/Desa:</span> {village}
            </div>
          )}
          {district && (
            <div className="kzl-region-line">
              <span className="kzl-region-key">Kecamatan:</span> {district}
            </div>
          )}
          {(city || province) && (
            <div className="kzl-region-line">
              {[city, province].filter(Boolean).join(', ')}
            </div>
          )}
          <div className="kzl-postal-row">
            KODE POS: <span className="kzl-postal-code">{postalCode}</span>
          </div>
        </div>
      </div>

      {/* ── Package Weight ── */}
      <div className="kzl-weight-box">
        <div className="kzl-weight-label">BERAT PAKET</div>
        {isComplete && totalGrams > 0 ? (
          <div className="kzl-weight-value">{totalGrams} GRAM</div>
        ) : (
          <div className="kzl-weight-incomplete">
            <div className="kzl-weight-incomplete-title">BERAT BELUM LENGKAP</div>
            <div className="kzl-weight-incomplete-sub">
              {totalGrams > 0
                ? `Terhitung: ${totalGrams} GRAM (ada produk tanpa berat)`
                : 'Data berat produk belum tersedia'}
            </div>
          </div>
        )}
      </div>

      {/* ── Optional: Shipping Notes ── */}
      {shippingNotes && (
        <div className="kzl-notes-box">
          <div className="kzl-notes-title">CATATAN PENGIRIMAN</div>
          <div className="kzl-notes-text">{shippingNotes}</div>
        </div>
      )}

      {/* ── Footer ── */}
      <div className="kzl-footer">
        <span>KREZOEMA — Internal Shipping Label</span>
        <span>Bukan Resi Resmi Ekspedisi</span>
      </div>
    </div>
  );
};

export const ShippingLabelDialog: React.FC<ShippingLabelDialogProps> = ({
  visible,
  order,
  onHide,
}) => {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!order) return null;

  const handlePrint = () => {
    window.print();
  };

  return (
    <>
      <Dialog
        header={
          <div className="flex items-center gap-2 font-bold text-gray-900" style={{ fontSize: '0.95rem' }}>
            <Printer style={{ width: 18, height: 18 }} />
            <span>Preview Label Pengiriman (100 × 150 mm)</span>
          </div>
        }
        visible={visible}
        style={{ width: '95vw', maxWidth: '520px' }}
        modal
        onHide={onHide}
        className="shipping-label-preview-dialog"
        footer={
          <div className="flex items-center justify-between gap-2 pt-2">
            <span className="text-xs text-gray-500">
              Ukuran cetak: 100 × 150 mm (Portrait)
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                label="Tutup"
                icon="pi pi-times"
                className="p-button-text p-button-secondary text-xs"
                onClick={onHide}
              />
              <Button
                type="button"
                label="Cetak Label"
                icon="pi pi-print"
                className="p-button-contrast text-xs font-semibold"
                style={{ backgroundColor: '#111827', borderColor: '#111827', color: '#ffffff' }}
                onClick={handlePrint}
              />
            </div>
          </div>
        }
      >
        <div className="kzl-preview-stage">
          <div className="kzl-preview-paper">
            <ShippingLabelContent order={order} />
          </div>
        </div>
      </Dialog>

      {/* Dedicated print portal mounted directly under document.body */}
      {mounted &&
        visible &&
        createPortal(
          <div id="krezoema-print-root" aria-hidden="true">
            <ShippingLabelContent order={order} />
          </div>,
          document.body
        )}

      {/* Scoped + Print Styles */}
      <style jsx global>{`
        /* Hide print-only portal on screen */
        #krezoema-print-root {
          display: none;
        }

        /* Screen Preview Stage */
        .kzl-preview-stage {
          background: #e5e7eb;
          padding: 16px;
          border-radius: 8px;
          display: flex;
          justify-content: center;
          align-items: flex-start;
          overflow-x: auto;
        }

        .kzl-preview-paper {
          background: #ffffff;
          box-shadow: 0 2px 10px rgba(0, 0, 0, 0.15);
          flex-shrink: 0;
        }

        /* Responsive scale down on very narrow mobile screens without changing print size */
        @media screen and (max-width: 440px) {
          .kzl-preview-stage {
            padding: 8px;
          }
          .kzl-preview-paper {
            zoom: 0.78;
          }
        }

        /* ── Label Layout (Monochrome, High-Contrast Black & White) ── */
        .krezoema-shipping-label {
          width: 100mm;
          height: 150mm;
          box-sizing: border-box;
          padding: 5mm;
          background: #ffffff;
          color: #000000;
          font-family: Arial, Helvetica, sans-serif;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          gap: 3mm;
          border: 1px solid #000000;
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
        }

        .kzl-header {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 3mm;
          padding-bottom: 3mm;
          border-bottom: 2px solid #000000;
        }

        .kzl-brand {
          display: flex;
          align-items: center;
          gap: 2.5mm;
        }

        .kzl-logo {
          width: 11mm;
          height: 11mm;
          object-fit: contain;
          filter: grayscale(100%) contrast(180%);
          display: block;
          flex-shrink: 0;
        }

        .kzl-brand-name {
          font-size: 13pt;
          font-weight: 900;
          letter-spacing: 0.06em;
          line-height: 1.1;
          color: #000000;
        }

        .kzl-brand-sub {
          font-size: 6.5pt;
          font-weight: 700;
          letter-spacing: 0.04em;
          color: #000000;
          margin-top: 0.5mm;
        }

        .kzl-order-meta {
          text-align: right;
          flex-shrink: 0;
        }

        .kzl-meta-label {
          font-size: 6.5pt;
          font-weight: 700;
          letter-spacing: 0.05em;
          color: #000000;
        }

        .kzl-order-number {
          font-family: 'Courier New', Courier, monospace;
          font-size: 8.5pt;
          font-weight: 800;
          color: #000000;
          line-height: 1.2;
        }

        .kzl-order-date {
          font-size: 7.5pt;
          font-weight: 600;
          color: #000000;
          margin-top: 0.5mm;
        }

        /* Recipient Block */
        .kzl-recipient-box {
          flex: 1;
          border: 2px solid #000000;
          padding: 3.5mm;
          display: flex;
          flex-direction: column;
          justify-content: flex-start;
        }

        .kzl-section-title {
          font-size: 7.5pt;
          font-weight: 800;
          letter-spacing: 0.08em;
          color: #000000;
          margin-bottom: 1.5mm;
        }

        .kzl-recipient-name {
          font-size: 16pt;
          font-weight: 900;
          line-height: 1.15;
          color: #000000;
          word-break: break-word;
          overflow-wrap: anywhere;
          margin-bottom: 1.5mm;
        }

        .kzl-recipient-phone {
          font-size: 11pt;
          font-weight: 800;
          line-height: 1.25;
          color: #000000;
        }

        .kzl-divider {
          border-top: 1.5px solid #000000;
          margin: 3mm 0;
        }

        .kzl-address-label {
          font-size: 7.5pt;
          font-weight: 800;
          letter-spacing: 0.08em;
          color: #000000;
          margin-bottom: 1.5mm;
        }

        .kzl-address-street {
          font-size: 11pt;
          font-weight: 700;
          line-height: 1.38;
          color: #000000;
          word-break: break-word;
          overflow-wrap: anywhere;
          margin-bottom: 2.5mm;
        }

        .kzl-address-region {
          font-size: 10pt;
          font-weight: 600;
          line-height: 1.4;
          color: #000000;
        }

        .kzl-region-line {
          word-break: break-word;
          overflow-wrap: anywhere;
        }

        .kzl-region-key {
          font-weight: 700;
        }

        .kzl-postal-row {
          margin-top: 2mm;
          font-size: 10.5pt;
          font-weight: 800;
          color: #000000;
        }

        .kzl-postal-code {
          font-family: 'Courier New', Courier, monospace;
          font-size: 11.5pt;
          font-weight: 900;
          letter-spacing: 0.06em;
        }

        /* Package Weight Block */
        .kzl-weight-box {
          border: 1.5px solid #000000;
          padding: 2.5mm 3mm;
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 3mm;
        }

        .kzl-weight-label {
          font-size: 7.5pt;
          font-weight: 800;
          letter-spacing: 0.08em;
          color: #000000;
          flex-shrink: 0;
        }

        .kzl-weight-value {
          font-size: 13pt;
          font-weight: 900;
          letter-spacing: 0.03em;
          color: #000000;
          text-align: right;
        }

        .kzl-weight-incomplete {
          text-align: right;
        }

        .kzl-weight-incomplete-title {
          font-size: 9.5pt;
          font-weight: 900;
          color: #000000;
          line-height: 1.2;
        }

        .kzl-weight-incomplete-sub {
          font-size: 7pt;
          font-weight: 700;
          color: #000000;
          line-height: 1.25;
        }

        /* Notes Block */
        .kzl-notes-box {
          border: 1.5px solid #000000;
          padding: 2.5mm 3mm;
        }

        .kzl-notes-title {
          font-size: 7pt;
          font-weight: 800;
          letter-spacing: 0.06em;
          color: #000000;
          margin-bottom: 0.8mm;
        }

        .kzl-notes-text {
          font-size: 9pt;
          font-weight: 700;
          line-height: 1.3;
          color: #000000;
          word-break: break-word;
          overflow-wrap: anywhere;
        }

        /* Footer */
        .kzl-footer {
          border-top: 1px solid #000000;
          padding-top: 2mm;
          display: flex;
          justify-content: space-between;
          align-items: center;
          font-size: 6.5pt;
          font-weight: 700;
          color: #000000;
        }

        /* ── Print Rules: 100 x 150 mm Portrait, Label Only ── */
        @page {
          size: 100mm 150mm portrait;
          margin: 0;
        }

        @media print {
          html,
          body {
            width: 100mm !important;
            height: 150mm !important;
            margin: 0 !important;
            padding: 0 !important;
            background: #ffffff !important;
            overflow: hidden !important;
          }

          body > *:not(#krezoema-print-root) {
            display: none !important;
          }

          #krezoema-print-root {
            display: block !important;
            position: fixed !important;
            top: 0 !important;
            left: 0 !important;
            width: 100mm !important;
            height: 150mm !important;
            margin: 0 !important;
            padding: 0 !important;
            background: #ffffff !important;
            z-index: 999999 !important;
          }

          #krezoema-print-root .krezoema-shipping-label {
            width: 100mm !important;
            height: 150mm !important;
            border: 1px solid #000000 !important;
          }
        }
      `}</style>
    </>
  );
};
