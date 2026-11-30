'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { Toast } from 'primereact/toast';
import {
  Bell,
  CheckCheck,
  ShoppingCart,
  RefreshCw,
  Clock,
  Eye,
  Package,
  XCircle,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { AdminNotification } from '@/types/ecommerce';
import { ecommerceService } from '@/app/api/ecommerce/ecommerceService';
import { formatRupiah, formatTimeAgo, extractErrorMessage } from '@/app/api/ecommerce/client';

interface NotificationHistoryProps {
  basePath?: string;
}

type FilterValue = 'all' | 'unread';

const FILTERS: { label: string; value: FilterValue }[] = [
  { label: 'Semua', value: 'all' },
  { label: 'Belum Dibaca', value: 'unread' },
];

export const NotificationHistory: React.FC<NotificationHistoryProps> = ({
  basePath = '/admin/pesanan',
}) => {
  const router = useRouter();
  const toast = useRef<Toast>(null);

  const [notifications, setNotifications] = useState<AdminNotification[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [selectedFilter, setSelectedFilter] = useState<FilterValue>('all');
  const [page, setPage] = useState<number>(1);
  const [perPage] = useState<number>(10);
  const [totalRecords, setTotalRecords] = useState<number>(0);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isMarkingAll, setIsMarkingAll] = useState<boolean>(false);

  const fetchNotifications = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const res = await ecommerceService.getNotifications({
        page,
        per_page: perPage,
        unread_only: selectedFilter === 'unread',
      });

      setNotifications(res.data || []);
      setTotalRecords(res.meta?.total || 0);
      setUnreadCount(res.unread_count ?? res.meta?.unread_count ?? 0);
    } catch (err: unknown) {
      setErrorMessage(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [page, perPage, selectedFilter]);

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  // ── Sinkronisasi saat NotificationBell mark-all dari dropdown ─────────────
  // Bell men-dispatch 'notification-read' setelah mark-all berhasil
  useEffect(() => {
    const handleNotificationRead = () => {
      // Re-fetch agar daftar & badge di halaman ini langsung terupdate
      fetchNotifications();
    };

    window.addEventListener('notification-read', handleNotificationRead);
    return () => {
      window.removeEventListener('notification-read', handleNotificationRead);
    };
  }, [fetchNotifications]);

  const handleMarkAllAsRead = async () => {
    if (unreadCount === 0 || isMarkingAll) return;

    setIsMarkingAll(true);
    try {
      await ecommerceService.markAllNotificationsAsRead();
      setNotifications((prev) =>
        prev.map((item) => ({ ...item, is_read: true, read_at: new Date().toISOString() }))
      );
      setUnreadCount(0);
      // Beri sinyal ke NotificationBell agar badge-nya langsung terupdate
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('notification-read'));
      }
      toast.current?.show({
        severity: 'success',
        summary: 'Berhasil',
        detail: 'Semua notifikasi ditandai sebagai telah dibaca.',
        life: 3000,
      });
    } catch (err: unknown) {
      toast.current?.show({
        severity: 'error',
        summary: 'Gagal',
        detail: extractErrorMessage(err),
        life: 3000,
      });
    } finally {
      setIsMarkingAll(false);
    }
  };

  const handleNotificationClick = async (item: AdminNotification) => {
    if (!item.is_read) {
      try {
        await ecommerceService.markNotificationAsRead(item.id);
        setNotifications((prev) =>
          prev.map((notif) =>
            notif.id === item.id ? { ...notif, is_read: true, read_at: new Date().toISOString() } : notif
          )
        );
        setUnreadCount((prev) => Math.max(0, prev - 1));
        // Beri sinyal ke NotificationBell agar badge-nya langsung terupdate
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('notification-read'));
        }
      } catch {
        // Non-blocking error
      }
    }

    if (item.data?.order_id) {
      router.push(`${basePath}?orderId=${item.data.order_id}`);
    } else {
      router.push(basePath);
    }
  };

  const totalPages = Math.ceil(totalRecords / perPage) || 1;

  /* ── helper: label rentang item yang ditampilkan ── */
  const rangeStart = totalRecords === 0 ? 0 : (page - 1) * perPage + 1;
  const rangeEnd = Math.min(page * perPage, totalRecords);

  return (
    <div className="nh-page">
      <Toast ref={toast} />

      {/* ══════════════════════════════════════════
          HEADER
      ══════════════════════════════════════════ */}
      <div className="nh-header">
        <div className="nh-header-left">
          {/* Ikon dekoratif */}
          <div className="nh-header-icon">
            <Bell className="w-5 h-5" />
          </div>

          {/* Judul + badge */}
          <div className="nh-header-text">
            <div className="nh-header-title-row">
              <h1 className="nh-title">Notifikasi</h1>
              {unreadCount > 0 && (
                <span className="nh-unread-badge">{unreadCount} belum dibaca</span>
              )}
            </div>
            <p className="nh-subtitle">
              Pantau seluruh aktivitas pesanan masuk dari pelanggan
            </p>
          </div>
        </div>

        {/* Aksi kanan */}
        <div className="nh-header-actions">
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={handleMarkAllAsRead}
              disabled={isMarkingAll}
              className="nh-btn-mark-all"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              <span>{isMarkingAll ? 'Menandai…' : 'Tandai Semua Dibaca'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => fetchNotifications()}
            className="nh-btn-refresh"
            title="Segarkan"
            aria-label="Segarkan"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'nh-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* ══════════════════════════════════════════
          FILTER TABS
      ══════════════════════════════════════════ */}
      <div className="nh-filter-bar">
        {FILTERS.map((f) => (
          <button
            key={f.value}
            type="button"
            onClick={() => {
              setSelectedFilter(f.value);
              setPage(1);
            }}
            className={`nh-filter-tab ${selectedFilter === f.value ? 'active' : ''}`}
          >
            {f.label}
            {f.value === 'unread' && unreadCount > 0 && (
              <span className="nh-filter-count">{unreadCount}</span>
            )}
          </button>
        ))}
      </div>

      {/* ══════════════════════════════════════════
          DAFTAR NOTIFIKASI
      ══════════════════════════════════════════ */}
      <div className="nh-list-wrap">

        {/* ── Loading ── */}
        {loading && (
          <div className="nh-state-box">
            <RefreshCw className="nh-spin" style={{ width: 28, height: 28, color: '#D96C91' }} />
            <p className="nh-state-title">Memuat notifikasi…</p>
          </div>
        )}

        {/* ── Error ── */}
        {!loading && errorMessage && (
          <div className="nh-state-box">
            <div className="nh-state-icon" style={{ backgroundColor: '#FEE2E2', color: '#DC2626' }}>
              <XCircle className="w-6 h-6" />
            </div>
            <p className="nh-state-title">Gagal memuat notifikasi</p>
            <p className="nh-state-desc">{errorMessage}</p>
            <button
              type="button"
              onClick={() => fetchNotifications()}
              className="nh-btn-retry"
            >
              Coba Lagi
            </button>
          </div>
        )}

        {/* ── Empty ── */}
        {!loading && !errorMessage && notifications.length === 0 && (
          <div className="nh-state-box">
            <div className="nh-state-icon">
              <Package className="w-7 h-7" />
            </div>
            <p className="nh-state-title">
              {selectedFilter === 'unread'
                ? 'Semua sudah dibaca'
                : 'Belum ada notifikasi'}
            </p>
            <p className="nh-state-desc">
              {selectedFilter === 'unread'
                ? 'Tidak ada notifikasi yang belum dibaca saat ini.'
                : 'Notifikasi pesanan baru akan muncul di sini secara otomatis.'}
            </p>
          </div>
        )}

        {/* ── List ── */}
        {!loading && !errorMessage && notifications.length > 0 && (
          <ul className="nh-list">
            {notifications.map((item) => {
              const isUnread = !item.is_read;
              const data = item.data || {};
              const isCancelled =
                item.type?.includes('OrderCancelled') ||
                data.notification_type === 'order_cancelled' ||
                data.status === 'cancelled';

              return (
                <li
                  key={item.id}
                  onClick={() => handleNotificationClick(item)}
                  className={`nh-item ${isUnread ? 'unread' : 'read'} ${isCancelled ? 'cancelled' : ''}`}
                >
                  {/* Indikator garis kiri */}
                  <span className="nh-item-bar" aria-hidden="true" />

                  {/* Ikon kategori */}
                  <div className={`nh-item-icon ${isCancelled ? 'cancelled' : isUnread ? 'unread' : 'read'}`}>
                    {isCancelled
                      ? <XCircle className="w-4 h-4" />
                      : <ShoppingCart className="w-4 h-4" />
                    }
                  </div>

                  {/* Konten utama */}
                  <div className="nh-item-body">
                    {/* Baris atas: judul + badges */}
                    <div className="nh-item-top">
                      <span className={`nh-item-title ${isUnread ? 'unread' : ''}`}>
                        {isCancelled ? 'Pesanan Dibatalkan' : 'Pesanan Baru Masuk'}
                      </span>
                      <div className="nh-item-badges">
                        {isUnread && (
                          <span className={`nh-badge-status new ${isCancelled ? 'cancelled' : ''}`}>
                            Baru
                          </span>
                        )}
                        {!isUnread && (
                          <span className="nh-badge-status read">Dibaca</span>
                        )}
                        {isCancelled && (
                          <span className="nh-badge-cancelled">Dibatalkan</span>
                        )}
                      </div>
                    </div>

                    {/* Nomor pesanan */}
                    {data.order_number && (
                      <p className="nh-item-order-num">{data.order_number}</p>
                    )}

                    {/* Deskripsi */}
                    <p className="nh-item-desc">
                      {isCancelled ? (
                        <>
                          Pesanan dari{' '}
                          <strong>{data.customer_name || 'Pelanggan'}</strong>{' '}
                          telah dibatalkan.
                          {data.cancellation_reason && (
                            <span className="nh-item-cancel-reason">
                              {' '}Alasan: {data.cancellation_reason}
                            </span>
                          )}
                        </>
                      ) : (
                        <>
                          Pesanan dari{' '}
                          <strong>{data.customer_name || 'Pelanggan'}</strong>{' '}
                          dengan total{' '}
                          <span className="nh-item-amount">{formatRupiah(data.total_amount)}</span>
                        </>
                      )}
                    </p>

                    {/* Waktu */}
                    <div className="nh-item-time">
                      <Clock className="w-3 h-3" />
                      <span>{formatTimeAgo(item.created_at || data.created_at)}</span>
                    </div>
                  </div>

                  {/* Tombol aksi */}
                  <div className="nh-item-action">
                    <button
                      type="button"
                      className="nh-btn-view"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleNotificationClick(item);
                      }}
                      aria-label="Lihat Pesanan"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span className="nh-btn-view-label">Lihat</span>
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* ══════════════════════════════════════════
          PAGINATION
      ══════════════════════════════════════════ */}
      {totalRecords > perPage && (
        <div className="nh-pagination">
          <span className="nh-pagination-info">
            {rangeStart}–{rangeEnd} dari {totalRecords} notifikasi
          </span>

          <div className="nh-pagination-nav">
            <button
              type="button"
              className="nh-pagination-btn"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              aria-label="Halaman sebelumnya"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <span className="nh-pagination-pages">
              {page} / {totalPages}
            </span>

            <button
              type="button"
              className="nh-pagination-btn"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              aria-label="Halaman berikutnya"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
