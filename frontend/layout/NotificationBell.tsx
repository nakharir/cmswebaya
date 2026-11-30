'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { Bell, CheckCheck, Package, ShoppingCart, RefreshCw, ExternalLink, Clock } from 'lucide-react';
import { AdminNotification } from '@/types/ecommerce';
import { ecommerceService } from '@/app/api/ecommerce/ecommerceService';
import { getAuthToken, formatRupiah, formatTimeAgo, extractErrorMessage } from '@/app/api/ecommerce/client';

export const NotificationBell: React.FC = () => {
  const router = useRouter();

  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [notifications, setNotifications] = useState<AdminNotification[]>([]);
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [isMarkingAll, setIsMarkingAll] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [basePath, setBasePath] = useState<string>('/admin/pesanan');
  const [historyPath, setHistoryPath] = useState<string>('/admin/notifikasi');

  const containerRef = useRef<HTMLDivElement>(null);
  const isFetchingRef = useRef<boolean>(false);

  // Determine user basePath (admin vs operator) based on cookie
  useEffect(() => {
    try {
      if (typeof document !== 'undefined') {
        const cookies = document.cookie.split(';');
        const userInfoCookie = cookies.find((c) => c.trim().startsWith('user-info='));
        if (userInfoCookie) {
          const val = userInfoCookie.split('=')[1];
          const user = JSON.parse(decodeURIComponent(val));
          if (user?.status === 2 || user?.status === 3) {
            setBasePath('/operator/pesanan');
            setHistoryPath('/operator/notifikasi');
          } else {
            setBasePath('/admin/pesanan');
            setHistoryPath('/admin/notifikasi');
          }
        }
      }
    } catch {
      // Fallback to /admin/pesanan
    }
  }, []);

  // Fetch unread count for badge
  const fetchUnreadCount = useCallback(async () => {
    const token = getAuthToken();
    if (!token) return;

    if (isFetchingRef.current) return;
    isFetchingRef.current = true;

    try {
      const count = await ecommerceService.getUnreadNotificationCount();
      setUnreadCount(count);
    } catch (err: unknown) {
      console.warn('Gagal mengambil jumlah notifikasi:', err);
    } finally {
      isFetchingRef.current = false;
    }
  }, []);

  // Fetch recent notifications for dropdown
  const fetchRecentNotifications = useCallback(async () => {
    const token = getAuthToken();
    if (!token) return;

    setLoading(true);
    setErrorMessage(null);

    try {
      const res = await ecommerceService.getNotifications({ page: 1, per_page: 8 });
      setNotifications(res.data || []);
      setUnreadCount(res.unread_count ?? res.meta?.unread_count ?? 0);
    } catch (err: unknown) {
      setErrorMessage(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  // ── Polling implementation (every 30 seconds, optimized for tab visibility) ──
  useEffect(() => {
    // Initial fetch of badge count
    fetchUnreadCount();

    const intervalTime = 30000; // 30 detik

    const poll = () => {
      // Skip if browser tab is hidden/inactive
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
        return;
      }
      fetchUnreadCount();
      // If dropdown is currently open, also refresh the list
      if (isOpen) {
        fetchRecentNotifications();
      }
    };

    const intervalId = setInterval(poll, intervalTime);

    // Listen for tab focus/visibility change: immediately poll when user returns to tab
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        poll();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [fetchUnreadCount, fetchRecentNotifications, isOpen]);

  // Click outside listener to close dropdown
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  // Handle bell click
  const handleToggleDropdown = () => {
    const nextState = !isOpen;
    setIsOpen(nextState);
    if (nextState) {
      fetchRecentNotifications();
    }
  };

  // Handle click on a single notification
  const handleNotificationClick = async (notification: AdminNotification) => {
    // Optimistically mark as read
    if (!notification.is_read) {
      try {
        setNotifications((prev) =>
          prev.map((item) =>
            item.id === notification.id ? { ...item, is_read: true, read_at: new Date().toISOString() } : item
          )
        );
        setUnreadCount((prev) => Math.max(0, prev - 1));
        await ecommerceService.markNotificationAsRead(notification.id);
      } catch (err: unknown) {
        console.warn('Gagal menandai notifikasi telah dibaca:', err);
      }
    }

    setIsOpen(false);

    // Navigate to order list with orderId query param to trigger dialog
    const targetOrderId = notification.data?.order_id;
    if (targetOrderId) {
      router.push(`${basePath}?orderId=${targetOrderId}`);
    } else {
      router.push(basePath);
    }
  };

  // Handle mark all as read
  const handleMarkAllAsRead = async () => {
    if (unreadCount === 0 || isMarkingAll) return;

    setIsMarkingAll(true);
    try {
      await ecommerceService.markAllNotificationsAsRead();
      setNotifications((prev) =>
        prev.map((item) => ({ ...item, is_read: true, read_at: new Date().toISOString() }))
      );
      setUnreadCount(0);
    } catch (err: unknown) {
      console.warn('Gagal menandai semua notifikasi:', err);
    } finally {
      setIsMarkingAll(false);
    }
  };

  return (
    <div ref={containerRef} className="notification-bell-container">
      {/* ── Bell Icon Button ── */}
      <button
        type="button"
        onClick={handleToggleDropdown}
        className={`notification-bell-btn ${isOpen ? 'active' : ''}`}
        title="Notifikasi"
        aria-label="Notifikasi"
      >
        <Bell style={{ width: '1.25rem', height: '1.25rem' }} />

        {/* ── Badge Jumlah Notifikasi Belum Dibaca ── */}
        {unreadCount > 0 && (
          <span className="notification-bell-badge">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {/* ── Dropdown Panel ── */}
      {isOpen && (
        <div className="notification-dropdown-panel">
          {/* ── 1. Header Dropdown ── */}
          <div className="notification-dropdown-header">
            <div className="notification-header-title-wrap">
              <span className="notification-header-title">Notifikasi</span>
              {unreadCount > 0 && (
                <span className="notification-header-badge">
                  {unreadCount} baru
                </span>
              )}
            </div>

            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllAsRead}
                disabled={isMarkingAll}
                className="notification-mark-all-btn"
                title="Tandai semua telah dibaca"
              >
                <CheckCheck
                  style={{ width: 14, height: 14 }}
                  className={isMarkingAll ? 'notif-spin' : ''}
                />
                <span>Tandai semua dibaca</span>
              </button>
            )}
          </div>

          {/* ── 2. Body List (Scrollable) ── */}
          <div className="notification-dropdown-body">
            {loading ? (
              <div className="notification-loading-state">
                <RefreshCw
                  className="notif-spin"
                  style={{ width: 22, height: 22, color: '#D96C91' }}
                />
                <span>Memuat notifikasi...</span>
              </div>
            ) : errorMessage ? (
              <div className="notification-error-state">
                <p className="notification-error-text">{errorMessage}</p>
                <button
                  type="button"
                  onClick={fetchRecentNotifications}
                  className="notification-retry-btn"
                >
                  Coba Lagi
                </button>
              </div>
            ) : notifications.length === 0 ? (
              <div className="notification-empty-state">
                <div className="notification-empty-icon">
                  <Package style={{ width: 22, height: 22 }} />
                </div>
                <p className="notification-empty-title">Belum ada notifikasi pesanan</p>
                <p className="notification-empty-desc">
                  Notifikasi otomatis muncul ketika ada pesanan baru dari pelanggan.
                </p>
              </div>
            ) : (
              notifications.map((item) => {
                const isUnread = !item.is_read;
                const data = item.data || {};

                return (
                  <div
                    key={item.id}
                    onClick={() => handleNotificationClick(item)}
                    className={`notification-dropdown-item ${isUnread ? 'unread' : 'read'}`}
                  >
                    {/* 1. Ikon pesanan */}
                    <div
                      className={`notification-item-icon-box ${
                        isUnread ? 'unread' : 'read'
                      }`}
                    >
                      <ShoppingCart style={{ width: 18, height: 18 }} />
                    </div>

                    {/* Content: Susun vertikal dan proporsional */}
                    <div className="notification-item-content">
                      {/* Baris 1: Jenis notifikasi & Badge Baru */}
                      <div className="notification-item-header">
                        <span className="notification-item-type">
                          Pesanan baru masuk
                        </span>
                        {isUnread && (
                          <span className="notification-badge-baru">
                            Baru
                          </span>
                        )}
                      </div>

                      {/* Baris 2: Nomor pesanan */}
                      <div className="notification-item-order">
                        <span>{data.order_number || 'Pesanan'}</span>
                      </div>

                      {/* Baris 3: Nama pelanggan & Total pembayaran */}
                      <div className="notification-item-details">
                        <div className="notification-detail-row">
                          <span className="detail-label">Pelanggan:</span>
                          <span className="detail-value">
                            {data.customer_name || 'Pelanggan'}
                          </span>
                        </div>
                        <div className="notification-detail-row">
                          <span className="detail-label">Total:</span>
                          <span className="detail-amount">
                            {formatRupiah(data.total_amount)}
                          </span>
                        </div>
                      </div>

                      {/* Baris 4: Waktu notifikasi */}
                      <div className="notification-item-time">
                        <Clock style={{ width: 12, height: 12, flexShrink: 0 }} />
                        <span>{formatTimeAgo(item.created_at || data.created_at)}</span>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* ── 3. Footer: Lihat semua riwayat notifikasi ── */}
          <div className="notification-dropdown-footer">
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                router.push(historyPath);
              }}
              className="notification-view-all-btn"
            >
              <span>Lihat semua riwayat notifikasi</span>
              <ExternalLink style={{ width: 13, height: 13 }} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
