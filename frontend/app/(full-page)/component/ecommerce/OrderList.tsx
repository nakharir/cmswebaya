'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { DataTable } from 'primereact/datatable';
import { Column } from 'primereact/column';
import { Button } from 'primereact/button';
import { InputText } from 'primereact/inputtext';
import { Dropdown } from 'primereact/dropdown';
import { Tag } from 'primereact/tag';
import { Toast } from 'primereact/toast';
import { ProgressSpinner } from 'primereact/progressspinner';
import {
  ShoppingBag,
  Search,
  RefreshCw,
  Eye,
  AlertCircle,
  Truck,
  Filter,
} from 'lucide-react';
import { EcommerceOrder } from '@/types/ecommerce';
import { ecommerceService } from '@/app/api/ecommerce/ecommerceService';
import { formatRupiah, extractErrorMessage } from '@/app/api/ecommerce/client';
import {
  OrderDetailDialog,
  getOrderStatusLabel,
  getOrderStatusSeverity,
  getPaymentStatusLabel,
  getPaymentStatusSeverity,
} from './OrderDetailDialog';

interface OrderListProps {
  basePath?: string;
}

const STATUS_FILTER_OPTIONS = [
  { label: 'Semua Status', value: 'all' },
  { label: 'Menunggu Konfirmasi', value: 'pending' },
  { label: 'Dikonfirmasi', value: 'confirmed' },
  { label: 'Sedang Diproses', value: 'processing' },
  { label: 'Sedang Dikirim', value: 'shipped' },
  { label: 'Selesai', value: 'completed' },
  { label: 'Dibatalkan', value: 'cancelled' },
];

export const OrderList: React.FC<OrderListProps> = ({ basePath = '/admin/pesanan' }) => {
  const toast = useRef<Toast>(null);

  const [orders, setOrders] = useState<EcommerceOrder[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [search, setSearch] = useState<string>('');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Pagination State
  const [page, setPage] = useState<number>(1);
  const [perPage, setPerPage] = useState<number>(10);
  const [totalRecords, setTotalRecords] = useState<number>(0);

  // Detail Dialog State
  const [selectedOrder, setSelectedOrder] = useState<EcommerceOrder | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState<boolean>(false);

  const fetchOrders = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const response = await ecommerceService.getOrders({
        search: search.trim() || undefined,
        status: selectedStatus !== 'all' ? selectedStatus : undefined,
        page,
        per_page: perPage,
      });

      setOrders(response.data || []);
      setTotalRecords(response.meta?.total || response.data?.length || 0);
    } catch (err: unknown) {
      setErrorMessage(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [search, selectedStatus, page, perPage]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  // Auto-open order detail if orderId query param is present (e.g. from notification click)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const urlParams = new URLSearchParams(window.location.search);
    const orderIdParam = urlParams.get('orderId');
    if (orderIdParam) {
      const orderIdNum = parseInt(orderIdParam, 10);
      if (!isNaN(orderIdNum)) {
        ecommerceService
          .getOrder(orderIdNum)
          .then((ord) => {
            if (ord) {
              setSelectedOrder(ord);
              setIsDetailOpen(true);
            }
          })
          .catch((err) => {
            console.error('Failed to load order from notification link:', err);
          });
      }
    }
  }, []);

  const handleOrderUpdated = (updated: EcommerceOrder) => {
    setOrders((prev) =>
      prev.map((o) => (o.id === updated.id ? updated : o))
    );
    setSelectedOrder(updated);
    toast.current?.show({
      severity: 'success',
      summary: 'Status Diperbarui',
      detail: `Pesanan ${updated.order_number} berhasil diperbarui menjadi ${getOrderStatusLabel(updated.status)}.`,
      life: 3000,
    });
  };

  const openOrderDetail = (order: EcommerceOrder) => {
    setSelectedOrder(order);
    setIsDetailOpen(true);
  };

  const header = (
    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        padding: '4px 2px',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <ShoppingBag style={{ width: 20, height: 20, color: '#db2777', flexShrink: 0 }} />
        <span style={{ fontWeight: 700, fontSize: '1.0625rem', color: '#1f2937' }}>
          Daftar Pesanan
        </span>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
        {/* Status Filter */}
        <div style={{ width: 180 }}>
          <Dropdown
            value={selectedStatus}
            options={STATUS_FILTER_OPTIONS}
            onChange={(e) => {
              setSelectedStatus(e.value);
              setPage(1);
            }}
            style={{ width: '100%', fontSize: '0.8125rem' }}
          />
        </div>

        {/* Search Bar */}
        <div className="p-input-icon-left" style={{ width: 230 }}>
          <i className="pi pi-search" style={{ color: '#9ca3af' }} />
          <InputText
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                setPage(1);
                fetchOrders();
              }
            }}
            placeholder="Cari order / nama / WA..."
            style={{ width: '100%', fontSize: '0.8125rem', height: 36 }}
          />
        </div>

        {/* Refresh Button */}
        <Button
          icon={<RefreshCw style={{ width: 14, height: 14 }} className={loading ? 'pi-spin' : ''} />}
          onClick={() => fetchOrders()}
          className="p-button-outlined p-button-secondary"
          style={{ height: 36, width: 36, padding: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
          tooltip="Segarkan Data"
          tooltipOptions={{ position: 'top' }}
        />
      </div>
    </div>
  );

  return (
    <div
      className="card"
      style={{
        border: '1px solid #e5e7eb',
        borderRadius: 12,
        padding: 16,
        background: '#ffffff',
        boxShadow: '0 1px 2px rgba(0, 0, 0, 0.04)',
      }}
    >
      <style>{`
        .order-list-table .p-datatable-thead > tr > th {
          padding: 10px 12px;
          font-size: 0.75rem;
          font-weight: 700;
          color: #4b5563;
          text-transform: uppercase;
          letter-spacing: 0.03em;
          background: #f9fafb;
          border-bottom: 1px solid #e5e7eb;
          vertical-align: middle;
          white-space: nowrap;
        }
        .order-list-table .p-datatable-tbody > tr > td {
          padding: 11px 12px;
          vertical-align: middle;
          border-bottom: 1px solid #f3f4f6;
          font-size: 0.8125rem;
        }
        .order-list-table .p-datatable-tbody > tr:hover {
          background-color: #fdf2f8;
        }
        .order-list-table .order-number-link {
          background: transparent;
          border: none;
          padding: 0;
          margin: 0;
          font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
          font-weight: 700;
          font-size: 0.8125rem;
          line-height: 1.4;
          color: #db2777;
          text-align: left;
          cursor: pointer;
          transition: color 0.15s ease;
        }
        .order-list-table .order-number-link:hover {
          color: #9d174d;
          text-decoration: underline;
        }
        .order-list-table .p-tag {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          padding: 3px 9px;
          border-radius: 6px;
          font-size: 0.6875rem;
          font-weight: 600;
          line-height: 1.35;
          white-space: nowrap;
          text-align: center;
        }
        .order-list-table .order-detail-btn {
          height: 30px;
          padding: 0 10px;
          font-size: 0.75rem;
          font-weight: 600;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 5px;
          white-space: nowrap;
        }
        .order-list-table .p-datatable-wrapper {
          overflow-x: auto;
        }
      `}</style>
      <Toast ref={toast} />

      {errorMessage && (
        <div
          style={{
            marginBottom: 14,
            padding: '10px 12px',
            background: '#fef2f2',
            border: '1px solid #fecaca',
            color: '#b91c1c',
            fontSize: '0.75rem',
            borderRadius: 8,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <AlertCircle style={{ width: 16, height: 16, flexShrink: 0, color: '#dc2626' }} />
          <span>{errorMessage}</span>
        </div>
      )}

      <DataTable
        value={orders}
        header={header}
        loading={loading}
        dataKey="id"
        paginator
        rows={perPage}
        totalRecords={totalRecords}
        lazy
        first={(page - 1) * perPage}
        onPage={(e) => {
          setPage((e.page ?? 0) + 1);
          setPerPage(e.rows);
        }}
        rowsPerPageOptions={[10, 20, 50]}
        responsiveLayout="scroll"
        tableStyle={{ minWidth: '1120px' }}
        className="p-datatable-sm order-list-table"
        emptyMessage="Belum ada pesanan yang sesuai."
      >
        <Column
          field="order_number"
          header="No. Pesanan"
          headerStyle={{ width: '185px', textAlign: 'left' }}
          bodyStyle={{ width: '185px', textAlign: 'left' }}
          body={(row: EcommerceOrder) => (
            <button
              type="button"
              onClick={() => openOrderDetail(row)}
              className="order-number-link"
            >
              {row.order_number}
            </button>
          )}
        />

        <Column
          header="Pelanggan"
          headerStyle={{ minWidth: '165px', textAlign: 'left' }}
          bodyStyle={{ minWidth: '165px', textAlign: 'left' }}
          body={(row: EcommerceOrder) => (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
              <span
                style={{
                  fontWeight: 600,
                  color: '#111827',
                  fontSize: '0.8125rem',
                  lineHeight: 1.35,
                }}
              >
                {row.shipping_name}
              </span>
              <span
                style={{
                  fontSize: '0.75rem',
                  color: '#6b7280',
                  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
                  lineHeight: 1.3,
                }}
              >
                {row.shipping_whatsapp}
              </span>
            </div>
          )}
        />

        <Column
          header="Pengiriman"
          headerStyle={{ width: '195px', textAlign: 'left' }}
          bodyStyle={{ width: '195px', textAlign: 'left' }}
          body={(row: EcommerceOrder) => (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
              <span
                style={{
                  fontSize: '0.75rem',
                  textTransform: 'uppercase',
                  fontWeight: 700,
                  color: '#374151',
                  lineHeight: 1.3,
                }}
              >
                {row.shipping_courier || row.shipping_method}
                {row.shipping_service ? ` (${row.shipping_service})` : ''}
              </span>
              {row.shipping_city && (
                <span
                  title={row.shipping_city}
                  style={{
                    fontSize: '0.75rem',
                    color: '#6b7280',
                    lineHeight: 1.35,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                    maxWidth: '175px',
                  }}
                >
                  {row.shipping_city}
                </span>
              )}
              {row.shipping_etd && (
                <span style={{ fontSize: '0.6875rem', color: '#6b7280', lineHeight: 1.3 }}>
                  Est: {row.shipping_etd}
                </span>
              )}
              {row.tracking_number && (
                <span
                  style={{
                    fontSize: '0.6875rem',
                    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
                    fontWeight: 600,
                    color: '#db2777',
                    lineHeight: 1.3,
                  }}
                >
                  Resi: {row.tracking_number}
                </span>
              )}
            </div>
          )}
        />

        <Column
          header="Item"
          headerStyle={{ width: '85px', textAlign: 'center' }}
          bodyStyle={{ width: '85px', textAlign: 'center' }}
          body={(row: EcommerceOrder) => (
            <span style={{ fontSize: '0.8125rem', color: '#374151', whiteSpace: 'nowrap' }}>
              {row.items?.length || 0} item
            </span>
          )}
        />

        <Column
          field="total"
          header="Total"
          headerStyle={{ width: '130px', textAlign: 'right' }}
          bodyStyle={{ width: '130px', textAlign: 'right' }}
          body={(row: EcommerceOrder) => (
            <span
              style={{
                fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
                fontWeight: 700,
                fontSize: '0.8125rem',
                color: '#111827',
                whiteSpace: 'nowrap',
              }}
            >
              {formatRupiah(row.total)}
            </span>
          )}
        />

        <Column
          field="status"
          header="Status"
          headerStyle={{ width: '130px', textAlign: 'center' }}
          bodyStyle={{ width: '130px', textAlign: 'center' }}
          body={(row: EcommerceOrder) => (
            <Tag
              value={getOrderStatusLabel(row.status)}
              severity={getOrderStatusSeverity(row.status)}
            />
          )}
        />

        <Column
          field="payment_status"
          header="Pembayaran"
          headerStyle={{ width: '145px', textAlign: 'center' }}
          bodyStyle={{ width: '145px', textAlign: 'center' }}
          body={(row: EcommerceOrder) => (
            <Tag
              value={getPaymentStatusLabel(row.payment_status || 'unpaid')}
              severity={getPaymentStatusSeverity(row.payment_status || 'unpaid')}
            />
          )}
        />

        <Column
          field="created_at"
          header="Tanggal"
          headerStyle={{ width: '115px', textAlign: 'center' }}
          bodyStyle={{ width: '115px', textAlign: 'center' }}
          body={(row: EcommerceOrder) => (
            <span style={{ fontSize: '0.75rem', color: '#6b7280', whiteSpace: 'nowrap' }}>
              {new Date(row.created_at).toLocaleDateString('id-ID', {
                day: '2-digit',
                month: 'short',
                year: 'numeric',
              })}
            </span>
          )}
        />

        <Column
          header="Aksi"
          headerStyle={{ width: '105px', textAlign: 'center' }}
          bodyStyle={{ width: '105px', textAlign: 'center' }}
          body={(row: EcommerceOrder) => (
            <Button
              icon={<Eye style={{ width: 14, height: 14 }} />}
              label="Detail"
              onClick={() => openOrderDetail(row)}
              className="p-button-sm p-button-outlined p-button-secondary order-detail-btn"
            />
          )}
        />
      </DataTable>

      {/* Order Detail Dialog */}
      <OrderDetailDialog
        visible={isDetailOpen}
        order={selectedOrder}
        onHide={() => setIsDetailOpen(false)}
        onOrderUpdated={handleOrderUpdated}
      />
    </div>
  );
};
