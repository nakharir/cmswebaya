import React from 'react';
import { PageLoadingFallback } from '@/app/(full-page)/component/PageLoadingFallback';

export default function AdminLoading() {
    return <PageLoadingFallback label="Memuat halaman admin..." />;
}
