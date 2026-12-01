'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import { PageLoadingFallback } from '@/app/(full-page)/component/PageLoadingFallback';

const CategoryList = dynamic(
  () => import('@/app/(full-page)/component/ecommerce/CategoryList').then((mod) => mod.CategoryList),
  { loading: () => <PageLoadingFallback label="Memuat daftar kategori..." /> }
);

export default function OperatorKategoriPage() {
  return <CategoryList />;
}
