<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Notifications\DatabaseNotification;

class PruneOldNotifications extends Command
{
    /**
     * The name and signature of the console command.
     *
     * @var string
     */
    protected $signature = 'notifications:prune';

    /**
     * The console command description.
     *
     * @var string
     */
    protected $description = 'Hapus notifikasi yang sudah dibaca dan berusia minimal 7 hari (168 jam) sejak dibuat.';

    /**
     * Execute the console command.
     */
    public function handle(): int
    {
        // Hitung batas waktu tepat 7 hari (168 jam) berdasarkan timestamp & timezone aplikasi
        $cutoff = now()->subHours(168);

        // Hapus langsung di database tanpa memuat seluruh record ke memori:
        // Hanya notifikasi yang sudah dibaca (read_at IS NOT NULL) dan created_at <= cutoff.
        $deletedCount = DatabaseNotification::query()
            ->whereNotNull('read_at')
            ->where('created_at', '<=', $cutoff)
            ->delete();

        $this->info("Berhasil menghapus {$deletedCount} notifikasi lama yang sudah dibaca (sebelum {$cutoff->toDateTimeString()}).");

        return self::SUCCESS;
    }
}
