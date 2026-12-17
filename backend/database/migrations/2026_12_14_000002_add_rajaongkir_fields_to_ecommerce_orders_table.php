<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('ecommerce_orders', function (Blueprint $table) {
            if (!Schema::hasColumn('ecommerce_orders', 'shipping_courier_code')) {
                $table->string('shipping_courier_code', 30)->nullable()->after('shipping_courier');
            }
            if (!Schema::hasColumn('ecommerce_orders', 'shipping_service_code')) {
                $table->string('shipping_service_code', 30)->nullable()->after('shipping_service');
            }
            if (!Schema::hasColumn('ecommerce_orders', 'shipping_destination_id')) {
                $table->unsignedBigInteger('shipping_destination_id')->nullable()->after('shipping_postal_code');
            }
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('ecommerce_orders', function (Blueprint $table) {
            $columns = [];
            foreach (['shipping_courier_code', 'shipping_service_code', 'shipping_destination_id'] as $col) {
                if (Schema::hasColumn('ecommerce_orders', $col)) {
                    $columns[] = $col;
                }
            }
            if (!empty($columns)) {
                $table->dropColumn($columns);
            }
        });
    }
};
