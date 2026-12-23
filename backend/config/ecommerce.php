<?php

return [
    /*
    |--------------------------------------------------------------------------
    | Manual Bank Transfer Configuration
    |--------------------------------------------------------------------------
    |
    | Destination bank details and payment window for manual transfer orders.
    |
    */
    'manual_transfer' => [
        'bank_name' => env('MANUAL_TRANSFER_BANK_NAME', 'BCA'),
        'account_number' => env('MANUAL_TRANSFER_ACCOUNT_NUMBER', 'Belum dikonfigurasi (BCA)'),
        'account_holder' => env('MANUAL_TRANSFER_ACCOUNT_HOLDER', 'EMY EKO DAMAYANTI'),
        'payment_deadline_hours' => (int) env('MANUAL_TRANSFER_DEADLINE_HOURS', 24),
    ],

    'payment_methods' => [
        'BRI' => [
            'code' => 'BRI',
            'bank_name' => 'Bank BRI',
            'account_number' => env('MANUAL_TRANSFER_BRI_ACCOUNT_NUMBER', '387601018870534'),
            'account_holder' => env('MANUAL_TRANSFER_BRI_ACCOUNT_HOLDER', 'EMY EKO DAMAYANTI'),
        ],
        'SEABANK' => [
            'code' => 'SEABANK',
            'bank_name' => 'SeaBank',
            'account_number' => env('MANUAL_TRANSFER_SEABANK_ACCOUNT_NUMBER', '901305358202'),
            'account_holder' => env('MANUAL_TRANSFER_SEABANK_ACCOUNT_HOLDER', 'EMY EKO DAMAYANTI'),
        ],
        'BCA' => [
            'code' => 'BCA',
            'bank_name' => 'Bank BCA',
            'account_number' => env('MANUAL_TRANSFER_BCA_ACCOUNT_NUMBER', '3280492018'),
            'account_holder' => env('MANUAL_TRANSFER_BCA_ACCOUNT_HOLDER', 'EMY EKO DAMAYANTI'),
        ],
    ],
];
