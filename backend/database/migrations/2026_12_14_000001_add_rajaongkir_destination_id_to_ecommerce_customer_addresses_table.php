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
        Schema::table('ecommerce_customer_addresses', function (Blueprint $table) {
            if (!Schema::hasColumn('ecommerce_customer_addresses', 'rajaongkir_destination_id')) {
                $table->unsignedBigInteger('rajaongkir_destination_id')->nullable()->after('postal_code')->index();
            }
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('ecommerce_customer_addresses', function (Blueprint $table) {
            if (Schema::hasColumn('ecommerce_customer_addresses', 'rajaongkir_destination_id')) {
                $table->dropIndex(['rajaongkir_destination_id']);
                $table->dropColumn('rajaongkir_destination_id');
            }
        });
    }
};
