<?php

namespace App\Services\Ecommerce;

use App\Models\Ecommerce\Order;
use App\Models\Ecommerce\OrderStatusHistory;
use App\Models\Ecommerce\Product;
use App\Models\Ecommerce\ProductVariant;
use App\Models\User;
use App\Notifications\OrderCancelledAdminNotification;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class OrderCancellationService
{
    /**
     * Cancel an order centrally for either admin or customer.
     *
     * @param Order $order The order instance (will be re-locked inside transaction)
     * @param User $actor The user performing cancellation
     * @param string $actorType 'customer' or 'admin'
     * @param string $reason Cancellation reason
     * @param string|null $notes Additional notes / explanations
     * @return Order
     *
     * @throws HttpResponseException
     */
    public function cancel(
        Order $order,
        User $actor,
        string $actorType,
        string $reason,
        ?string $notes = null
    ): Order {
        $trimmedReason = trim($reason);
        $trimmedNotes = $notes !== null ? trim($notes) : null;

        // Perform cancellation atomically inside DB transaction
        $cancelledOrder = DB::transaction(function () use ($order, $actor, $actorType, $trimmedReason, $trimmedNotes) {
            // 1. Re-lock order row inside transaction to prevent race conditions & double cancellation
            $lockedOrder = Order::with('items')->lockForUpdate()->find($order->id);

            if (!$lockedOrder) {
                throw new HttpResponseException(response()->json([
                    'message' => 'Pesanan tidak ditemukan.',
                ], 404));
            }

            // 2. Validate current status
            if ($lockedOrder->status === Order::STATUS_CANCELLED) {
                throw new HttpResponseException(response()->json([
                    'message' => 'Pesanan ini sudah dibatalkan sebelumnya.',
                ], 422));
            }

            if ($lockedOrder->status === Order::STATUS_SHIPPED) {
                throw new HttpResponseException(response()->json([
                    'message' => 'Pesanan yang sudah dikirim tidak dapat dibatalkan melalui mekanisme ini.',
                ], 422));
            }

            if ($lockedOrder->status === Order::STATUS_COMPLETED) {
                throw new HttpResponseException(response()->json([
                    'message' => 'Pesanan yang sudah selesai tidak dapat dibatalkan.',
                ], 422));
            }

            // 3. Actor-specific validation
            if ($actorType === 'customer') {
                // Ensure order ownership
                if ((int) $lockedOrder->customer_id !== (int) $actor->id) {
                    throw new HttpResponseException(response()->json([
                        'message' => 'Anda tidak memiliki hak akses untuk membatalkan pesanan ini.',
                    ], 403));
                }

                // If payment is already verified/paid, customer cannot cancel directly
                if ($lockedOrder->payment_status === Order::PAYMENT_STATUS_PAID) {
                    throw new HttpResponseException(response()->json([
                        'message' => 'Pesanan yang pembayarannya sudah terverifikasi tidak dapat dibatalkan langsung oleh pelanggan. Silakan hubungi Admin.',
                    ], 422));
                }

                // If order is processing, customer cannot cancel directly
                if ($lockedOrder->status === Order::STATUS_PROCESSING) {
                    throw new HttpResponseException(response()->json([
                        'message' => 'Pesanan yang sedang diproses tidak dapat dibatalkan langsung oleh pelanggan. Silakan hubungi Admin.',
                    ], 422));
                }

                // Customer can only cancel pending or confirmed orders
                if (!in_array($lockedOrder->status, [Order::STATUS_PENDING, Order::STATUS_CONFIRMED])) {
                    throw new HttpResponseException(response()->json([
                        'message' => 'Status pesanan saat ini tidak memungkinkan untuk dibatalkan.',
                    ], 422));
                }
            } elseif ($actorType === 'admin') {
                // Admin can cancel orders that are pending, confirmed, or processing
                $allowedAdminStatuses = [
                    Order::STATUS_PENDING,
                    Order::STATUS_CONFIRMED,
                    Order::STATUS_PROCESSING,
                ];

                if (!in_array($lockedOrder->status, $allowedAdminStatuses)) {
                    throw new HttpResponseException(response()->json([
                        'message' => "Pesanan dengan status '{$lockedOrder->status}' tidak dapat dibatalkan oleh Admin.",
                    ], 422));
                }
            } else {
                throw new HttpResponseException(response()->json([
                    'message' => 'Tipe aktor pembatalan tidak valid.',
                ], 422));
            }

            $oldStatus = $lockedOrder->status;

            // 4. Determine Refund Handling
            // If already paid, flag that refund handling is required (do NOT mark as automatically refunded)
            $requiresRefund = ($lockedOrder->payment_status === Order::PAYMENT_STATUS_PAID);
            $refundStatus = $requiresRefund ? 'pending' : 'none';

            // 5. Restore Inventory / Stock Safely & Atomically
            // Sort IDs deterministically to prevent deadlocks
            $variantIds = $lockedOrder->items
                ->pluck('variant_id')
                ->filter()
                ->unique()
                ->sort()
                ->values();

            $nonVariantProductIds = $lockedOrder->items
                ->filter(fn($i) => !$i->variant_id)
                ->pluck('product_id')
                ->unique()
                ->sort()
                ->values();

            $lockedVariants = collect();
            if ($variantIds->isNotEmpty()) {
                $lockedVariants = ProductVariant::whereIn('id', $variantIds)
                    ->lockForUpdate()
                    ->get()
                    ->keyBy('id');
            }

            $lockedProducts = collect();
            if ($nonVariantProductIds->isNotEmpty()) {
                $lockedProducts = Product::whereIn('id', $nonVariantProductIds)
                    ->lockForUpdate()
                    ->get()
                    ->keyBy('id');
            }

            // Aggregate quantities by variant
            $quantitiesByVariant = [];
            foreach ($lockedOrder->items as $item) {
                if ($item->variant_id) {
                    $quantitiesByVariant[$item->variant_id] = ($quantitiesByVariant[$item->variant_id] ?? 0) + $item->quantity;
                }
            }

            // Aggregate quantities by product for non-variant items
            $quantitiesByProduct = [];
            foreach ($lockedOrder->items as $item) {
                if (!$item->variant_id && $item->product_id) {
                    $quantitiesByProduct[$item->product_id] = ($quantitiesByProduct[$item->product_id] ?? 0) + $item->quantity;
                }
            }

            // Increment variant stock
            foreach ($quantitiesByVariant as $variantId => $qty) {
                if ($lockedVariants->has($variantId)) {
                    $lockedVariants->get($variantId)->increment('stock', $qty);
                }
            }

            // Increment non-variant product stock
            foreach ($quantitiesByProduct as $productId => $qty) {
                if ($lockedProducts->has($productId)) {
                    $lockedProducts->get($productId)->increment('stock', $qty);
                }
            }

            // 6. Update Order Status and Cancellation Attributes
            $lockedOrder->status = Order::STATUS_CANCELLED;
            $lockedOrder->cancelled_at = now();
            $lockedOrder->cancelled_by = $actorType;
            $lockedOrder->cancelled_by_id = $actor->id;
            $lockedOrder->cancellation_reason = $trimmedReason;
            $lockedOrder->cancellation_notes = $trimmedNotes;
            $lockedOrder->requires_refund = $requiresRefund;
            $lockedOrder->refund_status = $refundStatus;
            $lockedOrder->save();

            // 7. Record Status Transition in Order Status History
            OrderStatusHistory::create([
                'order_id' => $lockedOrder->id,
                'status' => Order::STATUS_CANCELLED,
                'previous_status' => $oldStatus,
                'changed_by_type' => $actorType,
                'changed_by_id' => $actor->id,
                'reason' => $trimmedReason,
                'notes' => $trimmedNotes,
            ]);

            return $lockedOrder;
        });

        // 8. If cancelled by customer, notify Admins (Status 1 Superadmin & Status 2 Admin)
        if ($actorType === 'customer') {
            try {
                $admins = User::whereIn('status', [1, 2])->get();
                foreach ($admins as $admin) {
                    $alreadyNotified = $admin->notifications()
                        ->where('type', OrderCancelledAdminNotification::class)
                        ->where(function ($q) use ($cancelledOrder) {
                            $q->where('data->order_id', (int) $cancelledOrder->id)
                              ->orWhere('data->order_number', $cancelledOrder->order_number);
                        })
                        ->exists();

                    if (!$alreadyNotified) {
                        $admin->notify(new OrderCancelledAdminNotification(
                            $cancelledOrder,
                            $trimmedReason,
                            $trimmedNotes
                        ));
                    }
                }
            } catch (\Throwable $e) {
                Log::error('Gagal mengirim notifikasi pembatalan pesanan ke admin: ' . $e->getMessage(), [
                    'order_id' => $cancelledOrder->id,
                    'order_number' => $cancelledOrder->order_number,
                ]);
            }
        }

        return $cancelledOrder->fresh(['items.product.primaryImage', 'customer', 'statusHistories', 'cancelledByUser']);
    }
}
