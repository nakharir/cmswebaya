'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import { Button } from 'primereact/button';
import { DataTable } from 'primereact/datatable';
import { Column } from 'primereact/column';
import { Tag } from 'primereact/tag';
import { Toast } from 'primereact/toast';
import {
  Package,
  CheckCircle2,
  Tags,
  AlertTriangle,
  AlertCircle,
  ShoppingCart,
  Plus,
  ArrowRight,
  RefreshCw,
  Eye,
  CreditCard,
  FileCheck2,
  Image as LucideImage,
} from 'lucide-react';
import {
  DashboardCriticalStockProduct,
  DashboardLatestProduct,
  DashboardStatsResponse,
  EcommerceOrder,
} from '@/types/ecommerce';
import { ecommerceService } from '@/app/api/ecommerce/ecommerceService';
import { extractErrorMessage, formatRupiah, getImageUrl } from '@/app/api/ecommerce/client';
import {
  OrderDetailDialog,
  getPaymentStatusLabel,
  getPaymentStatusSeverity,
} from './OrderDetailDialog';

interface DashboardOverviewProps {
  role: 'admin' | 'operator';
}

const formatPaymentMethodLabel = (order: EcommerceOrder): string => {
  if (order.payment_details?.bank_name) {
    return order.payment_details.bank_name;
  }

  const method = (order.payment_method || '').toUpperCase();
  switch (method) {
    case 'BRI':
      return 'Bank BRI';
    case 'SEABANK':
      return 'SeaBank';
    case 'BCA':
      return 'Bank BCA';
    default:
      return order.payment_method || 'Transfer Bank';
  }
};

export const DashboardOverview: React.FC<DashboardOverviewProps> = ({ role }) => {
  const isAdmin = role === 'admin';
  const basePath = isAdmin ? '/admin' : '/operator';
  const toast = useRef<Toast>(null);

  const [loading, setLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [dashboardData, setDashboardData] = useState<DashboardStatsResponse | null>(null);

  // Order Detail Modal State
  const [selectedOrder, setSelectedOrder] = useState<EcommerceOrder | null>(null);
  const [isOrderDetailOpen, setIsOrderDetailOpen] = useState<boolean>(false);

  const loadDashboardData = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const stats = await ecommerceService.getDashboardStats();
      setDashboardData(stats);
    } catch (err) {
      console.error('Failed to load dashboard statistics:', err);
      const message = extractErrorMessage(err);
      setErrorMessage(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);

  const handleOpenOrderDetail = (order: EcommerceOrder) => {
    setSelectedOrder(order);
    setIsOrderDetailOpen(true);
  };

  const handleOrderUpdated = (updated: EcommerceOrder) => {
    setSelectedOrder(updated);
    toast.current?.show({
      severity: 'success',
      summary: 'Pesanan Diperbarui',
      detail: `Status pesanan ${updated.order_number} berhasil diperbarui.`,
      life: 3000,
    });
    // Refresh dashboard stats so confirmed/paid/cancelled orders update immediately
    loadDashboardData();
  };

  const totalProducts = dashboardData?.total_products ?? 0;
  const activeProducts = dashboardData?.active_products ?? 0;
  const totalCategories = dashboardData?.total_categories ?? 0;
  const criticalStockCount = dashboardData?.critical_stock_count ?? 0;
  const outOfStockCount = dashboardData?.out_of_stock_count ?? 0;
  const lowStockTotalCount = dashboardData?.low_stock_total_count ?? 0;
  const safeStockCount = Math.max(0, totalProducts - lowStockTotalCount);

  const totalOrders = dashboardData?.total_orders ?? 0;
  const ordersNeedingConfirmationCount = dashboardData?.orders_needing_confirmation_count ?? 0;
  const waitingVerificationCount = dashboardData?.waiting_verification_count ?? 0;
  const ordersNeedingConfirmation = dashboardData?.orders_needing_confirmation ?? [];

  const criticalStockProducts = dashboardData?.critical_stock_products ?? [];
  const latestProducts = dashboardData?.latest_products ?? [];

  return (
    <div className="p-2 md:p-4">
      <Toast ref={toast} />

      {/* Header Section */}
      <div className="card mb-4 p-4 border-round-xl">
        <div className="flex flex-column md:flex-row md:align-items-center md:justify-content-between gap-3">
          <div>
            <div className="flex align-items-center gap-2 mb-1">
              <h1 className="text-2xl font-bold m-0" style={{ color: '#272329' }}>
                {isAdmin ? 'Dashboard Admin KREZOEMA' : 'Dashboard Operator KREZOEMA'}
              </h1>
              <span
                className="px-2 py-1 text-xs font-bold border-round"
                style={{ backgroundColor: '#F8E4EB', color: '#B94F76' }}
              >
                {isAdmin ? 'Panel Utama' : 'Panel Operator'}
              </span>
            </div>
            <p className="text-sm m-0" style={{ color: '#6B7280' }}>
              Creative Craft &amp; Handmade Accessories &bull;{' '}
              <span className="italic" style={{ color: '#B94F76' }}>
                &ldquo;Dari kreativitas menjadi karya, dari karya menjadi identitas.&rdquo;
              </span>
            </p>
          </div>

          {/* Quick Access Actions */}
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              label="Segarkan Data"
              icon={<RefreshCw size={14} className={`mr-2 ${loading ? 'pi-spin' : ''}`} />}
              className="p-button-sm p-button-outlined font-semibold"
              style={{ borderColor: '#D96C91', color: '#D96C91' }}
              onClick={loadDashboardData}
              disabled={loading}
            />
            <Link href={`${basePath}/produk/create`} className="no-underline">
              <Button
                label="Tambah Produk"
                icon={<Plus size={16} className="mr-2" />}
                className="p-button-sm border-none font-semibold"
                style={{ backgroundColor: '#D96C91', color: '#FFFFFF' }}
              />
            </Link>
            <Link href={`${basePath}/produk`} className="no-underline">
              <Button
                label="Kelola Produk"
                icon={<Package size={16} className="mr-2" />}
                className="p-button-sm p-button-outlined font-semibold"
                style={{ borderColor: '#6B7280', color: '#374151' }}
              />
            </Link>
            <Link href={`${basePath}/kategori`} className="no-underline">
              <Button
                label="Kategori"
                icon={<Tags size={16} className="mr-2" />}
                className="p-button-sm p-button-outlined font-semibold"
                style={{ borderColor: '#6B7280', color: '#374151' }}
              />
            </Link>
          </div>
        </div>
      </div>

      {errorMessage && (
        <div
          className="mb-4 p-3 border-round-lg flex align-items-center gap-2 text-sm"
          style={{ backgroundColor: '#FEF2F2', border: '1px solid #FECACA', color: '#B91C1C' }}
        >
          <AlertCircle size={18} />
          <span>Gagal memuat data dashboard: {errorMessage}</span>
        </div>
      )}

      {/* Metrics Summary Cards */}
      <div className="grid mb-4">
        {/* Total Produk */}
        <div className="col-12 sm:col-6 lg:col-2">
          <div
            className="card p-3 h-full flex flex-column justify-content-between"
            style={{ borderLeft: '4px solid #D96C91' }}
          >
            <div className="flex justify-content-between align-items-center mb-2">
              <span className="text-xs font-semibold text-gray-600">Total Produk</span>
              <div
                className="p-2 border-round"
                style={{ backgroundColor: '#F8E4EB', color: '#D96C91' }}
              >
                <Package size={18} />
              </div>
            </div>
            <div>
              <div className="text-2xl font-bold" style={{ color: '#272329' }}>
                {loading ? '...' : totalProducts}
              </div>
              <span className="text-xs font-medium text-gray-500">
                {totalCategories} Kategori terdaftar
              </span>
            </div>
          </div>
        </div>

        {/* Produk Aktif */}
        <div className="col-12 sm:col-6 lg:col-2">
          <div
            className="card p-3 h-full flex flex-column justify-content-between"
            style={{ borderLeft: '4px solid #10B981' }}
          >
            <div className="flex justify-content-between align-items-center mb-2">
              <span className="text-xs font-semibold text-gray-600">Produk Aktif</span>
              <div
                className="p-2 border-round"
                style={{ backgroundColor: '#DCFCE7', color: '#10B981' }}
              >
                <CheckCircle2 size={18} />
              </div>
            </div>
            <div>
              <div className="text-2xl font-bold" style={{ color: '#272329' }}>
                {loading ? '...' : activeProducts}
              </div>
              <span className="text-xs font-medium text-green-700">Tampil di katalog</span>
            </div>
          </div>
        </div>

        {/* Total Kategori */}
        <div className="col-12 sm:col-6 lg:col-2">
          <div
            className="card p-3 h-full flex flex-column justify-content-between"
            style={{ borderLeft: '4px solid #8B5CF6' }}
          >
            <div className="flex justify-content-between align-items-center mb-2">
              <span className="text-xs font-semibold text-gray-600">Total Kategori</span>
              <div
                className="p-2 border-round"
                style={{ backgroundColor: '#EDE9FE', color: '#8B5CF6' }}
              >
                <Tags size={18} />
              </div>
            </div>
            <div>
              <div className="text-2xl font-bold" style={{ color: '#272329' }}>
                {loading ? '...' : totalCategories}
              </div>
              <span className="text-xs font-medium text-gray-500">Craft &amp; Aksesoris</span>
            </div>
          </div>
        </div>

        {/* Stok Kritis */}
        <div className="col-12 sm:col-6 lg:col-2">
          <div
            className="card p-3 h-full flex flex-column justify-content-between"
            style={{ borderLeft: '4px solid #F59E0B' }}
          >
            <div className="flex justify-content-between align-items-center mb-2">
              <span className="text-xs font-semibold text-gray-600">Stok Kritis</span>
              <div
                className="p-2 border-round"
                style={{ backgroundColor: '#FEF3C7', color: '#F59E0B' }}
              >
                <AlertTriangle size={18} />
              </div>
            </div>
            <div>
              <div className="text-2xl font-bold" style={{ color: '#D97706' }}>
                {loading ? '...' : lowStockTotalCount}
              </div>
              <span className="text-xs font-medium text-amber-700">
                Stok &le; 5 item ({criticalStockCount} rendah)
              </span>
            </div>
          </div>
        </div>

        {/* Stok Habis */}
        <div className="col-12 sm:col-6 lg:col-2">
          <div
            className="card p-3 h-full flex flex-column justify-content-between"
            style={{ borderLeft: '4px solid #EF4444' }}
          >
            <div className="flex justify-content-between align-items-center mb-2">
              <span className="text-xs font-semibold text-gray-600">Stok Habis</span>
              <div
                className="p-2 border-round"
                style={{ backgroundColor: '#FEE2E2', color: '#EF4444' }}
              >
                <AlertCircle size={18} />
              </div>
            </div>
            <div>
              <div className="text-2xl font-bold" style={{ color: '#DC2626' }}>
                {loading ? '...' : outOfStockCount}
              </div>
              <span className="text-xs font-medium text-red-700">Perlu restock</span>
            </div>
          </div>
        </div>

        {/* Pesanan Perlu Konfirmasi */}
        <div className="col-12 sm:col-6 lg:col-2">
          <Link href={`${basePath}/pesanan`} className="no-underline block h-full">
            <div
              className="card p-3 h-full flex flex-column justify-content-between cursor-pointer"
              style={{ borderLeft: '4px solid #DB2777' }}
            >
              <div className="flex justify-content-between align-items-center mb-2">
                <span className="text-xs font-semibold text-gray-600">Perlu Konfirmasi</span>
                <div
                  className="p-2 border-round"
                  style={{ backgroundColor: '#FCE7F3', color: '#DB2777' }}
                >
                  <ShoppingCart size={18} />
                </div>
              </div>
              <div>
                <div className="text-2xl font-bold" style={{ color: '#BE185D' }}>
                  {loading ? '...' : ordersNeedingConfirmationCount}
                </div>
                <span className="text-xs font-medium text-gray-500">
                  {waitingVerificationCount > 0
                    ? `${waitingVerificationCount} siap verifikasi`
                    : `${totalOrders} total pesanan`}
                </span>
              </div>
            </div>
          </Link>
        </div>
      </div>

      {/* Section: Pesanan yang Memerlukan Konfirmasi */}
      <div className="card mb-4 p-4 border-round-xl">
        <div className="flex flex-column md:flex-row md:align-items-center justify-content-between mb-3 gap-2">
          <div>
            <div className="flex align-items-center gap-2 flex-wrap">
              <h2 className="text-xl font-bold m-0" style={{ color: '#272329' }}>
                Pesanan yang Memerlukan Konfirmasi
              </h2>
              <span
                className="px-2 py-1 text-xs font-bold border-round"
                style={{
                  backgroundColor: ordersNeedingConfirmationCount > 0 ? '#FCE7F3' : '#DCFCE7',
                  color: ordersNeedingConfirmationCount > 0 ? '#BE185D' : '#15803D',
                }}
              >
                {ordersNeedingConfirmationCount} Perlu Tindakan
              </span>
              {waitingVerificationCount > 0 && (
                <span
                  className="px-2 py-1 text-xs font-bold border-round"
                  style={{ backgroundColor: '#DBEAFE', color: '#1D4ED8' }}
                >
                  {waitingVerificationCount} Menunggu Verifikasi
                </span>
              )}
            </div>
            <p className="text-xs text-gray-500 m-0 mt-1">
              Pesanan belum dibayar atau sudah mengunggah bukti transfer dan menunggu konfirmasi Admin
            </p>
          </div>
          <Link href={`${basePath}/pesanan`} className="no-underline">
            <Button
              label="Lihat Semua Pesanan"
              icon={<ArrowRight size={14} className="ml-1" />}
              iconPos="right"
              className="p-button-text p-button-sm font-semibold"
              style={{ color: '#B94F76' }}
            />
          </Link>
        </div>

        <DataTable
          value={ordersNeedingConfirmation}
          loading={loading}
          responsiveLayout="scroll"
          className="p-datatable-sm"
          emptyMessage="Belum ada pesanan yang memerlukan konfirmasi pembayaran saat ini."
        >
          <Column
            field="order_number"
            header="No. Pesanan"
            body={(row: EcommerceOrder) => (
              <button
                type="button"
                onClick={() => handleOpenOrderDetail(row)}
                className="bg-transparent border-none p-0 font-bold text-sm cursor-pointer hover:underline"
                style={{ color: '#B94F76' }}
              >
                {row.order_number}
              </button>
            )}
            style={{ width: '170px' }}
          />
          <Column
            header="Pelanggan"
            body={(row: EcommerceOrder) => (
              <div>
                <div className="font-semibold text-sm text-gray-900">
                  {row.customer?.name || row.shipping_name}
                </div>
                <div className="text-xs text-gray-500 font-mono">{row.shipping_whatsapp}</div>
              </div>
            )}
          />
          <Column
            header="Metode Pembayaran"
            body={(row: EcommerceOrder) => (
              <div className="flex flex-column gap-1">
                <span className="text-xs font-semibold text-gray-800 flex align-items-center gap-1">
                  <CreditCard size={13} style={{ color: '#B94F76' }} />
                  {formatPaymentMethodLabel(row)}
                </span>
                {row.transfer_proof_url && (
                  <span
                    className="text-xs font-semibold inline-flex align-items-center gap-1"
                    style={{ color: '#1D4ED8' }}
                  >
                    <FileCheck2 size={12} />
                    Bukti transfer diunggah
                  </span>
                )}
              </div>
            )}
          />
          <Column
            field="total"
            header="Total"
            body={(row: EcommerceOrder) => (
              <span className="font-bold text-sm text-gray-900 font-mono">
                {formatRupiah(row.total)}
              </span>
            )}
          />
          <Column
            field="payment_status"
            header="Status Pembayaran"
            body={(row: EcommerceOrder) => (
              <Tag
                value={getPaymentStatusLabel(row.payment_status || 'unpaid')}
                severity={getPaymentStatusSeverity(row.payment_status || 'unpaid')}
                className="text-xs"
              />
            )}
          />
          <Column
            field="created_at"
            header="Tanggal"
            body={(row: EcommerceOrder) => (
              <span className="text-xs text-gray-600">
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
            body={(row: EcommerceOrder) => (
              <Button
                type="button"
                icon={<Eye size={14} className="mr-1" />}
                label="Detail"
                onClick={() => handleOpenOrderDetail(row)}
                className="p-button-sm p-button-outlined font-semibold"
                style={{ borderColor: '#D96C91', color: '#B94F76' }}
              />
            )}
            style={{ width: '110px' }}
          />
        </DataTable>
      </div>

      {/* Section: Produk Terbaru dari Real API */}
      <div className="card mb-4 p-4 border-round-xl">
        <div className="flex justify-content-between align-items-center mb-3">
          <div>
            <h2 className="text-xl font-bold m-0" style={{ color: '#272329' }}>
              Produk Terbaru
            </h2>
            <p className="text-xs text-gray-500 m-0">
              Daftar kerajinan dan aksesoris handmade terbaru terdaftar dari katalog server
            </p>
          </div>
          <Link href={`${basePath}/produk`} className="no-underline">
            <Button
              label="Lihat Semua Produk"
              icon={<ArrowRight size={14} className="ml-1" />}
              iconPos="right"
              className="p-button-text p-button-sm font-semibold"
              style={{ color: '#B94F76' }}
            />
          </Link>
        </div>

        <DataTable
          value={latestProducts}
          loading={loading}
          responsiveLayout="scroll"
          className="p-datatable-sm"
          emptyMessage="Belum ada data produk"
        >
          <Column
            header="Foto"
            body={(row: DashboardLatestProduct) => (
              <div className="w-2rem h-2rem border-round overflow-hidden bg-white border-1 surface-border flex align-items-center justify-content-center">
                {row.image ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={getImageUrl(row.image)}
                    alt={row.name}
                    className="w-full h-full"
                    style={{ objectFit: 'cover' }}
                  />
                ) : (
                  <LucideImage size={14} className="text-gray-400" />
                )}
              </div>
            )}
            style={{ width: '50px' }}
          />
          <Column
            field="name"
            header="Nama Produk"
            body={(row: DashboardLatestProduct) => (
              <div>
                <Link
                  href={`${basePath}/produk/${row.id}`}
                  className="font-semibold no-underline hover:underline block"
                  style={{ color: '#272329' }}
                >
                  {row.name}
                </Link>
                <span className="text-xs text-gray-500 font-mono">/{row.slug}</span>
              </div>
            )}
          />
          <Column
            field="category"
            header="Kategori"
            body={(row: DashboardLatestProduct) => (
              <span
                className="px-2 py-1 text-xs font-semibold border-round inline-block"
                style={{ backgroundColor: '#F8E4EB', color: '#B94F76' }}
              >
                {row.category?.name || 'Tanpa Kategori'}
              </span>
            )}
          />
          <Column
            field="base_price"
            header="Harga"
            body={(row: DashboardLatestProduct) => (
              <span className="font-semibold text-gray-800">{formatRupiah(row.base_price)}</span>
            )}
          />
          <Column
            header="Total Stok"
            body={(row: DashboardLatestProduct) => {
              const stock = Number(row.stock) || 0;
              const isZero = stock === 0;
              const isLow = stock > 0 && stock <= 5;
              return (
                <span
                  className={`font-bold text-xs px-2 py-1 border-round ${
                    isZero
                      ? 'bg-red-100 text-red-700'
                      : isLow
                      ? 'bg-amber-100 text-amber-800'
                      : 'text-gray-800'
                  }`}
                >
                  {stock} pcs
                </span>
              );
            }}
          />
          <Column
            field="is_active"
            header="Status"
            body={(row: DashboardLatestProduct) => (
              <Tag
                value={row.is_active ? 'Aktif' : 'Nonaktif'}
                severity={row.is_active ? 'success' : 'danger'}
                className="text-xs"
              />
            )}
          />
        </DataTable>
      </div>

      {/* Section: Monitoring Stok Kritis dari Real Data */}
      <div className="card p-4 border-round-xl">
        <div className="flex flex-column md:flex-row md:align-items-center justify-content-between mb-3 gap-2">
          <div>
            <div className="flex align-items-center gap-2">
              <h2 className="text-xl font-bold m-0" style={{ color: '#272329' }}>
                Monitoring Stok
              </h2>
              <span
                className="px-2 py-1 text-xs font-bold border-round"
                style={{
                  backgroundColor: lowStockTotalCount > 0 ? '#FEF3C7' : '#DCFCE7',
                  color: lowStockTotalCount > 0 ? '#B45309' : '#15803D',
                }}
              >
                {lowStockTotalCount > 0 ? `${lowStockTotalCount} Perhatian` : 'Semua Aman'}
              </span>
            </div>
            <p className="text-xs text-gray-500 m-0 mt-1">
              Pantau produk yang memiliki stok 5 pcs atau kurang (termasuk stok habis)
            </p>
          </div>

          <div className="flex gap-2 text-xs font-medium flex-wrap">
            <span
              className="px-2 py-1 border-round flex align-items-center gap-1"
              style={{ backgroundColor: '#DCFCE7', color: '#15803D' }}
            >
              &bull; Aman: {safeStockCount} item
            </span>
            <span
              className="px-2 py-1 border-round flex align-items-center gap-1"
              style={{ backgroundColor: '#FEF3C7', color: '#B45309' }}
            >
              &bull; Kritis (1-5): {criticalStockCount} item
            </span>
            <span
              className="px-2 py-1 border-round flex align-items-center gap-1"
              style={{ backgroundColor: '#FEE2E2', color: '#B91C1C' }}
            >
              &bull; Habis (0): {outOfStockCount} item
            </span>
          </div>
        </div>

        <DataTable
          value={criticalStockProducts}
          loading={loading}
          responsiveLayout="scroll"
          className="p-datatable-sm"
          emptyMessage="Seluruh stok produk masih aman (lebih dari 5 pcs)."
        >
          <Column field="sku" header="SKU / ID" style={{ width: '110px' }} />
          <Column
            field="name"
            header="Produk"
            body={(row: DashboardCriticalStockProduct) => (
              <Link
                href={`${basePath}/produk/${row.id}`}
                className="font-semibold text-gray-900 no-underline hover:underline"
              >
                {row.name}
              </Link>
            )}
          />
          <Column field="category" header="Kategori" />
          <Column
            field="stock"
            header="Sisa Stok"
            body={(row: DashboardCriticalStockProduct) => (
              <span
                className={`font-bold ${
                  row.stock === 0 ? 'text-red-600' : 'text-amber-600'
                }`}
              >
                {row.stock} / {row.min_stock} pcs
              </span>
            )}
            style={{ width: '120px' }}
          />
          <Column
            field="status"
            header="Status"
            body={(row: DashboardCriticalStockProduct) => (
              <span
                className={`px-2 py-1 text-xs font-bold border-round ${
                  row.status === 'Habis'
                    ? 'bg-red-100 text-red-700'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {row.status}
              </span>
            )}
            style={{ width: '100px' }}
          />
          <Column
            header="Catatan &amp; Rekomendasi"
            body={(row: DashboardCriticalStockProduct) => (
              <span className="text-xs text-gray-700">
                {row.stock === 0
                  ? `Stok produk habis. Segera produksi ulang karya "${row.name}".`
                  : `Sisa ${row.stock} pcs. Siapkan bahan ${row.material || 'craft'} untuk restock.`}
              </span>
            )}
          />
        </DataTable>
      </div>

      {/* Order Detail Modal */}
      <OrderDetailDialog
        visible={isOrderDetailOpen}
        order={selectedOrder}
        onHide={() => setIsOrderDetailOpen(false)}
        onOrderUpdated={handleOrderUpdated}
      />
    </div>
  );
};
