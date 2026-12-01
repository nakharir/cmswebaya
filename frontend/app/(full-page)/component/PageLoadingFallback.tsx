'use client';

import React from 'react';
import { ProgressSpinner } from 'primereact/progressspinner';

interface PageLoadingFallbackProps {
    label?: string;
}

export const PageLoadingFallback: React.FC<PageLoadingFallbackProps> = ({
    label = 'Memuat halaman...',
}) => {
    return (
        <div className="flex flex-column align-items-center justify-content-center py-8" style={{ minHeight: '50vh' }}>
            <ProgressSpinner style={{ width: '44px', height: '44px' }} strokeWidth="4" />
            <p className="text-gray-600 text-sm mt-3 font-medium">{label}</p>
        </div>
    );
};
