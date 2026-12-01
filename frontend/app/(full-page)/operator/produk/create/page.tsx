'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import { PageLoadingFallback } from '@/app/(full-page)/component/PageLoadingFallback';

const ProductForm = dynamic(
  () => import('@/app/(full-page)/component/ecommerce/ProductForm').then((mod) => mod.ProductForm),
  { loading: () => <PageLoadingFallback label="Memuat form produk..." /> }
);

export default function OperatorProdukCreatePage() {
  return <ProductForm mode="create" baseRedirectPath="/operator/produk" />;
}
