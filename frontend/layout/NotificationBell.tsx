'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { Bell, CheckCheck, ShoppingCart, RefreshCw, ExternalLink, Clock, XCircle } from 'lucide-react';
import { AdminNotification } from '@/types/ecommerce';
import { ecommerceService } from '@/app/api/ecommerce/ecommerceService';
import { getAuthToken, formatRupiah, formatTimeAgo, extractErrorMessage } from '@/app/api/ecommerce/client';

// ── Toast notifikasi baru (inline, tanpa dependency tambahan) ──────────────────
interface NewNotifToast {
    id: number;
    message: string;
}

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
    const [toasts, setToasts] = useState<NewNotifToast[]>([]);

    const containerRef = useRef<HTMLDivElement>(null);
    const isFetchingRef = useRef<boolean>(false);
    // Ref untuk deteksi notifikasi baru: hindari suara saat load awal
    const isInitialLoadRef = useRef<boolean>(true);
    const lastKnownCountRef = useRef<number>(0);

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

    // ── Putar suara notifikasi baru ──────────────────────────────────────────────
    const playNotificationSound = useCallback(() => {
        try {
            const audio = new Audio('/sounds/notification.mpeg');
            audio.volume = 0.6;
            const playPromise = audio.play();
            if (playPromise !== undefined) {
                playPromise.catch(() => {
                    // Browser memblokir autoplay — abaikan, aplikasi tetap berjalan normal
                });
            }
        } catch {
            // Fallback: jika Audio API tidak tersedia, abaikan
        }
    }, []);

    // ── Tampilkan toast notifikasi baru ──────────────────────────────────────────
    const showNewNotifToast = useCallback((count: number) => {
        const id = Date.now();
        const message = count === 1 ? 'Ada 1 notifikasi pesanan baru!' : `Ada ${count} notifikasi pesanan baru!`;
        setToasts((prev) => [...prev, { id, message }]);
        // Auto-dismiss setelah 5 detik
        setTimeout(() => {
            setToasts((prev) => prev.filter((t) => t.id !== id));
        }, 5000);
    }, []);

    // ── Fetch unread count untuk badge ───────────────────────────────────────────
    const fetchUnreadCount = useCallback(async () => {
        const token = getAuthToken();
        if (!token) return;

        if (isFetchingRef.current) return;
        isFetchingRef.current = true;

        try {
            const count = await ecommerceService.getUnreadNotificationCount();

            // Deteksi notifikasi baru: hanya setelah load awal, dan hanya jika jumlah naik
            if (!isInitialLoadRef.current && count > lastKnownCountRef.current) {
                const delta = count - lastKnownCountRef.current;
                playNotificationSound();
                showNewNotifToast(delta);
                // Jika dropdown sedang terbuka, refresh daftar agar notifikasi baru muncul di atas
                if (isOpen) {
                    // fetchRecentNotifications dipanggil melalui efek terpisah, trigger via flag
                }
            }

            lastKnownCountRef.current = count;
            isInitialLoadRef.current = false;
            setUnreadCount(count);
        } catch (err: unknown) {
            console.warn('Gagal mengambil jumlah notifikasi:', err);
        } finally {
            isFetchingRef.current = false;
        }
    }, [isOpen, playNotificationSound, showNewNotifToast]);

    // ── Fetch daftar notifikasi untuk dropdown (HANYA yang belum dibaca) ─────────
    const fetchRecentNotifications = useCallback(async () => {
        const token = getAuthToken();
        if (!token) return;

        setLoading(true);
        setErrorMessage(null);

        try {
            // Hanya ambil notifikasi yang belum dibaca, urutkan terbaru di atas
            const res = await ecommerceService.getNotifications({
                page: 1,
                per_page: 8,
                unread_only: true
            });
            setNotifications(res.data || []);
            // Sinkronkan unread count dari respons API
            const serverCount = res.unread_count ?? res.meta?.unread_count ?? 0;
            lastKnownCountRef.current = serverCount;
            setUnreadCount(serverCount);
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
        // Optimistically mark as read & hapus dari daftar (karena dropdown hanya unread)
        if (!notification.is_read) {
            try {
                setNotifications((prev) => prev.filter((item) => item.id !== notification.id));
                setUnreadCount((prev) => Math.max(0, prev - 1));
                lastKnownCountRef.current = Math.max(0, lastKnownCountRef.current - 1);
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
            // Kosongkan daftar karena dropdown hanya unread
            setNotifications([]);
            setUnreadCount(0);
            lastKnownCountRef.current = 0;
        } catch (err: unknown) {
            console.warn('Gagal menandai semua notifikasi:', err);
        } finally {
            setIsMarkingAll(false);
        }
    };

    // ── Dispatch event agar halaman notifikasi bisa sync badge ────────────────────
    // (halaman notifikasi juga polling mandiri, ini hanya sinyal cepat)
    const dispatchNotificationRead = useCallback(() => {
        if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('notification-read'));
        }
    }, []);

    // Panggil dispatch setelah mark-all
    const handleMarkAllAsReadWithDispatch = async () => {
        await handleMarkAllAsRead();
        dispatchNotificationRead();
    };

    // ── Listener: sinkronisasi badge saat halaman NotificationHistory melakukan mark-read ──
    // Ketika user membaca notifikasi dari halaman history, Bell langsung refresh badge
    useEffect(() => {
        const handleExternalRead = () => {
            // Re-fetch badge count dari server agar badge di Bell langsung terupdate
            // Gunakan setTimeout kecil agar server sempat commit perubahan terlebih dahulu
            setTimeout(() => {
                fetchUnreadCount();
            }, 300);
        };

        window.addEventListener('notification-read', handleExternalRead);
        return () => {
            window.removeEventListener('notification-read', handleExternalRead);
        };
    }, [fetchUnreadCount]);

    return (
        <>
            {/* ── Toast Notifikasi Baru ───────────────────────────────────────────── */}
            {toasts.length > 0 && (
                <div
                    style={{
                        position: 'fixed',
                        top: '1rem',
                        right: '1rem',
                        zIndex: 9999,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.5rem',
                        pointerEvents: 'none'
                    }}
                >
                    {toasts.map((t) => (
                        <div
                            key={t.id}
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '0.625rem',
                                padding: '0.75rem 1rem',
                                borderRadius: '0.75rem',
                                background: 'linear-gradient(135deg, #D96C91, #B94F76)',
                                color: '#ffffff',
                                boxShadow: '0 4px 16px rgba(185, 79, 118, 0.35)',
                                fontSize: '0.8125rem',
                                fontWeight: 600,
                                minWidth: '220px',
                                maxWidth: '320px',
                                pointerEvents: 'auto',
                                animation: 'notifToastIn 0.3s ease'
                            }}
                        >
                            <Bell style={{ width: 16, height: 16, flexShrink: 0 }} />
                            <span>{t.message}</span>
                        </div>
                    ))}
                </div>
            )}

            <div ref={containerRef} className="notification-bell-container">
                {/* ── Bell Icon Button ── */}
                <button type="button" onClick={handleToggleDropdown} className={`notification-bell-btn ${isOpen ? 'active' : ''}`} title="Notifikasi" aria-label="Notifikasi">
                    <Bell style={{ width: '1.25rem', height: '1.25rem' }} />

                    {/* ── Badge Jumlah Notifikasi Belum Dibaca ── */}
                    {unreadCount > 0 && <span className="notification-bell-badge">{unreadCount > 99 ? '99+' : unreadCount}</span>}
                </button>

                {/* ── Dropdown Panel ── */}
                {isOpen && (
                    <div className="notification-dropdown-panel">
                        {/* ── 1. Header Dropdown ── */}
                        <div className="notification-dropdown-header">
                            <div className="notification-header-title-wrap">
                                <span className="notification-header-title">Notifikasi</span>
                                {unreadCount > 0 && <span className="notification-header-badge">{unreadCount} belum dibaca</span>}
                            </div>

                            {unreadCount > 0 && (
                                <button type="button" onClick={handleMarkAllAsReadWithDispatch} disabled={isMarkingAll} className="notification-mark-all-btn" title="Tandai semua telah dibaca">
                                    <CheckCheck style={{ width: 14, height: 14 }} className={isMarkingAll ? 'notif-spin' : ''} />
                                    <span>Tandai semua dibaca</span>
                                </button>
                            )}
                        </div>

                        {/* ── 2. Body List (Scrollable) — hanya notifikasi belum dibaca ── */}
                        <div className="notification-dropdown-body">
                            {loading ? (
                                <div className="notification-loading-state">
                                    <RefreshCw className="notif-spin" style={{ width: 22, height: 22, color: '#D96C91' }} />
                                    <span>Memuat notifikasi...</span>
                                </div>
                            ) : errorMessage ? (
                                <div className="notification-error-state">
                                    <p className="notification-error-text">{errorMessage}</p>
                                    <button type="button" onClick={fetchRecentNotifications} className="notification-retry-btn">
                                        Coba Lagi
                                    </button>
                                </div>
                            ) : notifications.length === 0 ? (
                                <div className="notification-empty-state">
                                    <div className="notification-empty-icon">
                                        <CheckCheck style={{ width: 24, height: 24, color: '#16a34a' }} />
                                    </div>
                                    <p className="notification-empty-title">Semua sudah dibaca</p>
                                    <p className="notification-empty-desc">Tidak ada notifikasi baru. Notifikasi otomatis muncul ketika ada pesanan masuk.</p>
                                </div>
                            ) : (
                                notifications.map((item) => {
                                    // Karena dropdown hanya menampilkan unread, item selalu unread
                                    const data = item.data || {};
                                    const isCancelled = item.type?.includes('OrderCancelled') || data.notification_type === 'order_cancelled' || data.status === 'cancelled';

                                    return (
                                        <div key={item.id} onClick={() => handleNotificationClick(item)} className="notification-dropdown-item unread">
                                            {/* 1. Ikon notifikasi */}
                                            <div className="notification-item-icon-box unread" style={isCancelled ? { backgroundColor: '#fee2e2', color: '#dc2626' } : undefined}>
                                                {isCancelled ? <XCircle style={{ width: 18, height: 18 }} /> : <ShoppingCart style={{ width: 18, height: 18 }} />}
                                            </div>

                                            {/* Content */}
                                            <div className="notification-item-content">
                                                {/* Baris 1: Jenis notifikasi & Badge Baru */}
                                                <div className="notification-item-header">
                                                    <span className="notification-item-type" style={isCancelled ? { color: '#dc2626', fontWeight: 700 } : undefined}>
                                                        {isCancelled ? 'Pesanan Dibatalkan' : 'Pesanan baru masuk'}
                                                    </span>
                                                    <span className="notification-badge-baru" style={isCancelled ? { backgroundColor: '#fef2f2', color: '#b91c1c' } : undefined}>
                                                        Baru
                                                    </span>
                                                </div>

                                                {/* Baris 2: Nomor pesanan */}
                                                <div className="notification-item-order">
                                                    <span>{data.order_number || 'Pesanan'}</span>
                                                </div>

                                                {/* Baris 3: Info pembatalan atau total pembayaran */}
                                                <div className="notification-item-details">
                                                    <div className="notification-detail-row">
                                                        <span className="detail-label">Pelanggan:</span>
                                                        <span className="detail-value">{data.customer_name || 'Pelanggan'}</span>
                                                    </div>
                                                    {isCancelled && data.cancellation_reason ? (
                                                        <div className="notification-detail-row">
                                                            <span className="detail-label">Alasan:</span>
                                                            <span className="detail-value" style={{ color: '#b91c1c' }}>
                                                                {data.cancellation_reason}
                                                            </span>
                                                        </div>
                                                    ) : (
                                                        <div className="notification-detail-row">
                                                            <span className="detail-label">Total:</span>
                                                            <span className="detail-amount">{formatRupiah(data.total_amount)}</span>
                                                        </div>
                                                    )}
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
        </>
    );
};
