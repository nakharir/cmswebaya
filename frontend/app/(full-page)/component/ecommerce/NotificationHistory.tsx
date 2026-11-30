'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from 'primereact/button';
import { Dropdown } from 'primereact/dropdown';
import { Toast } from 'primereact/toast';
import {
  Bell,
  CheckCheck,
  ShoppingCart,
  RefreshCw,
  ExternalLink,
  Clock,
  Eye,
  CheckCircle,
  Package,
} from 'lucide-react';
import { AdminNotification } from '@/types/ecommerce';
import { ecommerceService } from '@/app/api/ecommerce/ecommerceService';
import { formatRupiah, formatTimeAgo, extractErrorMessage } from '@/app/api/ecommerce/client';

interface NotificationHistoryProps {
  basePath?: string;
}

const FILTER_OPTIONS = [
  { label: 'Semua Notifikasi', value: 'all' },
  { label: 'Hanya Belum Dibaca', value: 'unread' },
];

export const NotificationHistory: React.FC<NotificationHistoryProps> = ({
  basePath = '/admin/pesanan',
}) => {
  const router = useRouter();
  const toast = useRef<Toast>(null);

  const [notifications, setNotifications] = useState<AdminNotification[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [selectedFilter, setSelectedFilter] = useState<string>('all');
  const [page, setPage] = useState<number>(1);
  const [perPage, setPerPage] = useState<number>(10);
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

  const handleMarkAllAsRead = async () => {
    if (unreadCount === 0 || isMarkingAll) return;

    setIsMarkingAll(true);
    try {
      await ecommerceService.markAllNotificationsAsRead();
      setNotifications((prev) =>
        prev.map((item) => ({ ...item, is_read: true, read_at: new Date().toISOString() }))
      );
      setUnreadCount(0);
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

  return (
    <div className="card shadow-sm border border-gray-200 rounded-xl p-4 sm:p-6 bg-white">
      <Toast ref={toast} />

      {/* ── Header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-gray-100">
        <div className="flex items-center gap-3">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
            style={{ backgroundColor: '#F8E4EB', color: '#D96C91' }}
          >
            <Bell className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-bold text-gray-900 leading-tight">
              Riwayat Notifikasi Pesanan
            </h1>
            <p className="text-xs text-gray-500 mt-0.5">
              Kelola dan pantau seluruh aktivitas pesanan masuk dari pelanggan
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Filter Dropdown */}
          <div className="w-48">
            <Dropdown
              value={selectedFilter}
              options={FILTER_OPTIONS}
              onChange={(e) => {
                setSelectedFilter(e.value);
                setPage(1);
              }}
              className="w-full text-xs"
            />
          </div>

          {/* Mark All as Read Button */}
          {unreadCount > 0 && (
            <Button
              type="button"
              label={isMarkingAll ? 'Menandai...' : 'Tandai Semua Dibaca'}
              icon={<CheckCheck className="w-4 h-4 mr-1.5" />}
              onClick={handleMarkAllAsRead}
              disabled={isMarkingAll}
              className="p-button-outlined p-button-secondary text-xs h-9"
            />
          )}

          {/* Refresh Button */}
          <Button
            type="button"
            icon={<RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />}
            onClick={() => fetchNotifications()}
            className="p-button-outlined p-button-secondary text-xs h-9"
            tooltip="Segarkan"
            tooltipOptions={{ position: 'top' }}
          />
        </div>
      </div>

      {/* ── Content List ── */}
      <div className="mt-4">
        {loading ? (
          <div className="py-16 flex flex-col items-center justify-center text-gray-400 gap-2">
            <RefreshCw className="w-7 h-7 animate-spin text-pink-500" />
            <span className="text-xs font-medium">Memuat riwayat notifikasi...</span>
          </div>
        ) : errorMessage ? (
          <div className="py-12 text-center">
            <p className="text-sm text-red-600 mb-3">{errorMessage}</p>
            <Button
              label="Coba Lagi"
              icon="pi pi-refresh"
              onClick={() => fetchNotifications()}
              className="p-button-sm p-button-outlined p-button-danger text-xs"
            />
          </div>
        ) : notifications.length === 0 ? (
          <div className="py-16 flex flex-col items-center justify-center text-center text-gray-400 gap-3">
            <div
              className="w-16 h-16 rounded-2xl flex items-center justify-center"
              style={{ backgroundColor: '#F8E4EB', color: '#D96C91' }}
            >
              <Package className="w-8 h-8" />
            </div>
            <div>
              <p className="text-sm font-semibold text-gray-700">Tidak ada notifikasi ditemukan</p>
              <p className="text-xs text-gray-400 mt-1">
                {selectedFilter === 'unread'
                  ? 'Semua notifikasi telah dibaca.'
                  : 'Belum ada notifikasi pesanan yang tercatat.'}
              </p>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-gray-100 border border-gray-100 rounded-xl overflow-hidden">
            {notifications.map((item) => {
              const isUnread = !item.is_read;
              const data = item.data || {};

              return (
                <div
                  key={item.id}
                  onClick={() => handleNotificationClick(item)}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors cursor-pointer hover:bg-gray-50/80"
                  style={{
                    backgroundColor: isUnread ? '#FFF8FA' : '#FFFFFF',
                    borderLeft: isUnread ? '4px solid #D96C91' : '4px solid transparent',
                  }}
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    {/* Icon */}
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 mt-0.5"
                      style={{
                        backgroundColor: isUnread ? '#F8E4EB' : '#F3F4F6',
                        color: isUnread ? '#B94F76' : '#9CA3AF',
                      }}
                    >
                      <ShoppingCart className="w-5 h-5" />
                    </div>

                    {/* Notification info */}
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap mb-1">
                        <span
                          className={`font-mono text-sm tracking-tight ${
                            isUnread ? 'font-bold text-gray-900' : 'font-semibold text-gray-700'
                          }`}
                        >
                          {data.order_number || 'Pesanan Baru'}
                        </span>

                        {isUnread ? (
                          <span
                            className="px-2 py-0.5 text-[11px] font-bold rounded-full"
                            style={{ backgroundColor: '#F8E4EB', color: '#B94F76' }}
                          >
                            Baru
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 text-[11px] font-medium text-gray-400 bg-gray-100 rounded-full">
                            Sudah Dibaca
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-gray-600 mb-1.5">
                        Pesanan dari <strong className="text-gray-800">{data.customer_name || 'Pelanggan'}</strong>
                        {' '}dengan total pembayaran{' '}
                        <span className="font-bold text-pink-600">
                          {formatRupiah(data.total_amount)}
                        </span>
                      </p>

                      <div className="flex items-center gap-1.5 text-xs text-gray-400">
                        <Clock className="w-3.5 h-3.5" />
                        <span>{formatTimeAgo(item.created_at || data.created_at)}</span>
                      </div>
                    </div>
                  </div>

                  {/* Action Button */}
                  <div className="sm:self-center shrink-0">
                    <button
                      type="button"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                      style={{
                        backgroundColor: '#F8E4EB',
                        color: '#B94F76',
                        border: '1px solid #F3C4D5',
                      }}
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Lihat Pesanan</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ── Pagination ── */}
      {totalRecords > perPage && (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 mt-4 border-t border-gray-100">
          <span className="text-xs text-gray-500">
            Menampilkan halaman {page} dari {totalPages} ({totalRecords} total notifikasi)
          </span>

          <div className="flex items-center gap-1">
            <Button
              label="Sebelumnya"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="p-button-sm p-button-outlined p-button-secondary text-xs h-8"
            />
            <Button
              label="Selanjutnya"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="p-button-sm p-button-outlined p-button-secondary text-xs h-8"
            />
          </div>
        </div>
      )}
    </div>
  );
};
