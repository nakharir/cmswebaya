'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import { PageLoadingFallback } from '@/app/(full-page)/component/PageLoadingFallback';

const NotificationHistory = dynamic(
  () => import('@/app/(full-page)/component/ecommerce/NotificationHistory').then((mod) => mod.NotificationHistory),
  { loading: () => <PageLoadingFallback label="Memuat riwayat notifikasi..." /> }
);

export default function OperatorNotificationPage() {
  return <NotificationHistory basePath="/operator/pesanan" />;
}
