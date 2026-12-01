'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import { PageLoadingFallback } from '@/app/(full-page)/component/PageLoadingFallback';

const OrderList = dynamic(
  () => import('@/app/(full-page)/component/ecommerce/OrderList').then((mod) => mod.OrderList),
  { loading: () => <PageLoadingFallback label="Memuat daftar pesanan..." /> }
);

export default function OperatorPesananPage() {
  return <OrderList basePath="/operator/pesanan" />;
}
