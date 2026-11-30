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
            $table->timestamp('cancelled_at')->nullable()->after('status');
            $table->string('cancelled_by')->nullable()->after('cancelled_at');
            $table->unsignedBigInteger('cancelled_by_id')->nullable()->after('cancelled_by');
            $table->string('cancellation_reason')->nullable()->after('cancelled_by_id');
            $table->text('cancellation_notes')->nullable()->after('cancellation_reason');
            $table->boolean('requires_refund')->default(false)->after('cancellation_notes');
            $table->string('refund_status')->default('none')->after('requires_refund');
        });

        Schema::create('ecommerce_order_status_histories', function (Blueprint $table) {
            $table->id();
            $table->foreignId('order_id')->constrained('ecommerce_orders')->cascadeOnDelete();
            $table->string('status');
            $table->string('previous_status')->nullable();
            $table->string('changed_by_type')->default('system'); // 'admin', 'customer', 'system'
            $table->unsignedBigInteger('changed_by_id')->nullable();
            $table->string('reason')->nullable();
            $table->text('notes')->nullable();
            $table->timestamps();

            $table->index(['order_id', 'created_at']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('ecommerce_order_status_histories');

        Schema::table('ecommerce_orders', function (Blueprint $table) {
            $table->dropColumn([
                'cancelled_at',
                'cancelled_by',
                'cancelled_by_id',
                'cancellation_reason',
                'cancellation_notes',
                'requires_refund',
                'refund_status',
            ]);
        });
    }
};
