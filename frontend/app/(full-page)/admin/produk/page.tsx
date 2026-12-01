'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import { PageLoadingFallback } from '@/app/(full-page)/component/PageLoadingFallback';

const ProductList = dynamic(
  () => import('@/app/(full-page)/component/ecommerce/ProductList').then((mod) => mod.ProductList),
  { loading: () => <PageLoadingFallback label="Memuat daftar produk..." /> }
);

export default function AdminProdukPage() {
  return <ProductList basePath="/admin/produk" canCreate={true} canEdit={true} canDelete={true} />;
}
