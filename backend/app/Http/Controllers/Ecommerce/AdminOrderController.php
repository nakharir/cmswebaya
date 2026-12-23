<?php

namespace App\Http\Controllers\Ecommerce;

use App\Http\Controllers\Controller;
use App\Http\Resources\Ecommerce\OrderResource;
use App\Models\Ecommerce\Category;
use App\Models\Ecommerce\Order;
use App\Models\Ecommerce\OrderStatusHistory;
use App\Models\Ecommerce\Product;
use App\Models\Ecommerce\ProductVariant;
use App\Services\Ecommerce\OrderCancellationService;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class AdminOrderController extends Controller
{
    /**
     * Display a listing of orders for admin/operator.
     */
    public function index(Request $request): AnonymousResourceCollection
    {
        $query = Order::with(['items.product.primaryImage', 'customer', 'statusHistories', 'cancelledByUser'])->orderByDesc('id');

        // Filter by Search Query
        if ($request->filled('search')) {
            $search = trim($request->input('search'));
            $query->where(function ($q) use ($search) {
                $q->where('order_number', 'like', "%{$search}%")
                    ->orWhere('shipping_name', 'like', "%{$search}%")
                    ->orWhere('shipping_whatsapp', 'like', "%{$search}%")
                    ->orWhereHas('customer', function ($userQuery) use ($search) {
                        $userQuery->where('name', 'like', "%{$search}%")
                            ->orWhere('email', 'like', "%{$search}%");
                    });
            });
        }

        // Filter by Order Status
        if ($request->filled('status') && $request->input('status') !== 'all') {
            $query->where('status', $request->input('status'));
        }

        // Filter by Payment Status
        if ($request->filled('payment_status') && $request->input('payment_status') !== 'all') {
            $query->where('payment_status', $request->input('payment_status'));
        }

        $perPage = (int) $request->input('per_page', 20);
        $orders = $query->paginate($perPage);

        return OrderResource::collection($orders);
    }

    /**
     * Display the specified order for admin.
     */
    public function show(int $id): OrderResource|JsonResponse
    {
        $order = Order::with(['items.product.primaryImage', 'customer', 'statusHistories', 'cancelledByUser'])->find($id);

        if (!$order) {
            return response()->json([
                'message' => 'Pesanan tidak ditemukan.',
            ], 404);
        }

        return new OrderResource($order);
    }

    /**
     * Cancel the specified order by admin.
     */
    public function cancel(Request $request, int $id): JsonResponse|OrderResource
    {
        $request->validate([
            'reason' => ['required', 'string', 'max:255'],
            'notes' => [
                Rule::requiredIf(function () use ($request) {
                    $reason = strtolower(trim((string) $request->input('reason', '')));
                    return in_array($reason, ['alasan lainnya', 'lainnya']);
                }),
                'nullable',
                'string',
                'max:1000',
            ],
        ], [
            'reason.required' => 'Alasan pembatalan wajib diisi.',
            'reason.max' => 'Alasan pembatalan maksimal 255 karakter.',
            'notes.required' => 'Keterangan wajib diisi jika memilih alasan lainnya.',
            'notes.max' => 'Keterangan pembatalan maksimal 1000 karakter.',
        ]);

        $order = Order::with(['items', 'customer'])->find($id);

        if (!$order) {
            return response()->json([
                'message' => 'Pesanan tidak ditemukan.',
            ], 404);
        }

        $cancellationService = app(OrderCancellationService::class);
        $cancelledOrder = $cancellationService->cancel(
            $order,
            $request->user(),
            'admin',
            $request->input('reason'),
            $request->input('notes')
        );

        return new OrderResource($cancelledOrder);
    }

    /**
     * Update the specified order's status and details.
     */
    public function update(Request $request, int $id): JsonResponse
    {
        $order = Order::with('items')->find($id);

        if (!$order) {
            return response()->json([
                'message' => 'Pesanan tidak ditemukan.',
            ], 404);
        }

        if ($request->has('tracking_number')) {
            $trackingVal = $request->input('tracking_number');
            $request->merge([
                'tracking_number' => is_string($trackingVal) ? trim($trackingVal) : $trackingVal,
            ]);
        }

        $validated = $request->validate([
            'status' => [
                'sometimes',
                'required',
                'string',
                Rule::in(['pending', 'confirmed', 'processing', 'shipped', 'completed', 'cancelled']),
            ],
            'payment_status' => [
                'sometimes',
                'required',
                'string',
                Rule::in(Order::PAYMENT_STATUSES),
            ],
            'notes' => ['nullable', 'string', 'max:500'],
            'tracking_number' => [
                'sometimes',
                'required',
                'string',
                'min:3',
                'max:100',
                'regex:/^[A-Za-z0-9\-_\s]+$/',
            ],
        ], [
            'status.required' => 'Status pesanan wajib diisi.',
            'status.in' => 'Status pesanan tidak valid.',
            'payment_status.required' => 'Status pembayaran wajib diisi.',
            'payment_status.in' => 'Status pembayaran tidak valid.',
            'tracking_number.required' => 'Nomor resi tidak boleh kosong.',
            'tracking_number.string' => 'Nomor resi harus berupa teks.',
            'tracking_number.min' => 'Nomor resi minimal 3 karakter.',
            'tracking_number.max' => 'Nomor resi maksimal 100 karakter.',
            'tracking_number.regex' => 'Nomor resi hanya boleh berisi huruf, angka, spasi, tanda hubung (-), atau garis bawah (_).',
        ]);

        // If status is transitioning to cancelled, delegate to OrderCancellationService
        if (isset($validated['status']) && $validated['status'] === 'cancelled') {
            $cancellationService = app(OrderCancellationService::class);
            $reason = $request->input('reason', 'Dibatalkan oleh Admin melalui CMS');
            $notes = $request->input('notes');

            $cancelledOrder = $cancellationService->cancel($order, $request->user(), 'admin', $reason, $notes);

            return (new OrderResource($cancelledOrder))
                ->response()
                ->setStatusCode(200);
        }

        DB::transaction(function () use ($order, $validated, $request) {
            // Re-lock the order row inside the transaction
            $lockedOrder = Order::with('items')->lockForUpdate()->find($order->id);
            if (!$lockedOrder) {
                throw new HttpResponseException(response()->json([
                    'message' => 'Pesanan tidak ditemukan.',
                ], 404));
            }

            if (isset($validated['status'])) {
                $newStatus = $validated['status'];
                $oldStatus = $lockedOrder->status;

                if ($oldStatus === 'completed' && $newStatus !== 'completed') {
                    throw new HttpResponseException(response()->json([
                        'message' => 'Pesanan yang sudah selesai tidak dapat diubah statusnya.',
                    ], 422));
                }

                if ($oldStatus === 'shipped' && in_array($newStatus, ['pending', 'confirmed', 'processing'])) {
                    throw new HttpResponseException(response()->json([
                        'message' => 'Pesanan yang sudah dikirim tidak dapat dikembalikan ke status sebelumnya.',
                    ], 422));
                }

                $lockedOrder->status = $newStatus;

                // Record history for status change
                if ($oldStatus !== $newStatus) {
                    OrderStatusHistory::create([
                        'order_id' => $lockedOrder->id,
                        'status' => $newStatus,
                        'previous_status' => $oldStatus,
                        'changed_by_type' => 'admin',
                        'changed_by_id' => $request->user()?->id,
                        'reason' => $request->input('reason'),
                        'notes' => $request->input('notes'),
                    ]);
                }
            }

            if (isset($validated['payment_status'])) {
                $lockedOrder->payment_status = $validated['payment_status'];
            }

            if (array_key_exists('notes', $validated)) {
                $lockedOrder->notes = $validated['notes'];
            }

            if (array_key_exists('tracking_number', $validated)) {
                $lockedOrder->tracking_number = $validated['tracking_number'];
            }

            $lockedOrder->save();
        });

        return (new OrderResource($order->fresh(['items.product.primaryImage', 'customer', 'statusHistories', 'cancelledByUser'])))
            ->response()
            ->setStatusCode(200);
    }

    /**
     * Dashboard statistics for admin & operator.
     */
    public function dashboardStats(): JsonResponse
    {
        // Order counts by status
        $statusCounts = Order::selectRaw('status, COUNT(*) as count')
            ->groupBy('status')
            ->pluck('count', 'status');

        $totalOrders = Order::count();
        $activeOrders = Order::whereIn('status', [
            Order::STATUS_PENDING,
            Order::STATUS_CONFIRMED,
            Order::STATUS_PROCESSING,
            Order::STATUS_SHIPPED,
        ])->count();

        // Revenue: sum of total for orders with payment_status = 'paid'
        $totalRevenue = Order::where('payment_status', Order::PAYMENT_STATUS_PAID)->sum('total');

        // Monthly revenue (last 12 months)
        $monthlyRevenue = Order::selectRaw("DATE_FORMAT(created_at, '%Y-%m') as month, SUM(total) as revenue")
            ->where('payment_status', Order::PAYMENT_STATUS_PAID)
            ->where('created_at', '>=', now()->subMonths(12)->startOfMonth())
            ->groupByRaw("DATE_FORMAT(created_at, '%Y-%m')")
            ->orderBy('month')
            ->get();

        // Orders requiring payment confirmation:
        // Include unpaid or waiting_verification, exclude paid/rejected, cancelled, and completed.
        // Prioritize waiting_verification and orders that already have transfer_proof uploaded.
        $confirmationBaseQuery = Order::query()
            ->whereIn('payment_status', [
                Order::PAYMENT_STATUS_UNPAID,
                Order::PAYMENT_STATUS_WAITING_VERIFICATION,
            ])
            ->whereNotIn('status', [
                Order::STATUS_CANCELLED,
                Order::STATUS_COMPLETED,
            ]);

        $ordersNeedingConfirmationCount = (clone $confirmationBaseQuery)->count();
        $waitingVerificationCount = (clone $confirmationBaseQuery)
            ->where('payment_status', Order::PAYMENT_STATUS_WAITING_VERIFICATION)
            ->count();

        $ordersNeedingConfirmation = (clone $confirmationBaseQuery)
            ->with(['items.product.primaryImage', 'customer', 'statusHistories', 'cancelledByUser'])
            ->orderByRaw("CASE WHEN payment_status = ? THEN 0 ELSE 1 END ASC", [Order::PAYMENT_STATUS_WAITING_VERIFICATION])
            ->orderByRaw("CASE WHEN transfer_proof IS NOT NULL AND transfer_proof != '' THEN 0 ELSE 1 END ASC")
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->limit(10)
            ->get();

        // Recent orders (last 10)
        $recentOrders = Order::with('customer')
            ->orderByDesc('id')
            ->limit(10)
            ->get()
            ->map(fn($o) => [
                'id' => $o->id,
                'order_number' => $o->order_number,
                'customer_name' => $o->customer?->name ?? $o->shipping_name,
                'total' => $o->total,
                'status' => $o->status,
                'payment_status' => $o->payment_status,
                'created_at' => $o->created_at,
            ]);

        // Product & critical stock aggregation (threshold <= 5).
        // Matches ProductList stock calculation: sum of active variants stock if product has active variants,
        // otherwise product's own stock column.
        $variantAggSubquery = DB::table('ecommerce_product_variants')
            ->selectRaw('product_id, COUNT(*) as variant_count, COALESCE(SUM(stock), 0) as variant_stock, MIN(sku) as first_sku')
            ->where('is_active', true)
            ->groupBy('product_id');

        $effectiveStockExpr = 'CASE WHEN COALESCE(v_agg.variant_count, 0) > 0 THEN COALESCE(v_agg.variant_stock, 0) ELSE COALESCE(ecommerce_products.stock, 0) END';

        $productStatsRow = DB::table('ecommerce_products')
            ->leftJoinSub($variantAggSubquery, 'v_agg', 'v_agg.product_id', '=', 'ecommerce_products.id')
            ->selectRaw("
                COUNT(*) as total_products,
                SUM(CASE WHEN ecommerce_products.is_active = 1 THEN 1 ELSE 0 END) as active_products,
                SUM(CASE WHEN ({$effectiveStockExpr}) > 0 AND ({$effectiveStockExpr}) <= 5 THEN 1 ELSE 0 END) as critical_stock_count,
                SUM(CASE WHEN ({$effectiveStockExpr}) <= 0 THEN 1 ELSE 0 END) as out_of_stock_count
            ")
            ->first();

        $criticalStockProducts = DB::table('ecommerce_products')
            ->leftJoinSub($variantAggSubquery, 'v_agg', 'v_agg.product_id', '=', 'ecommerce_products.id')
            ->leftJoin('ecommerce_categories', 'ecommerce_categories.id', '=', 'ecommerce_products.category_id')
            ->selectRaw("
                ecommerce_products.id,
                ecommerce_products.name,
                ecommerce_products.slug,
                ecommerce_products.material,
                ecommerce_products.is_active,
                COALESCE(ecommerce_categories.name, 'Handmade Craft') as category_name,
                v_agg.first_sku,
                ({$effectiveStockExpr}) as effective_stock
            ")
            ->whereRaw("({$effectiveStockExpr}) <= 5")
            ->orderByRaw("({$effectiveStockExpr}) ASC, ecommerce_products.id DESC")
            ->limit(50)
            ->get()
            ->map(function ($row) {
                $stock = max(0, (int) $row->effective_stock);
                return [
                    'id' => (int) $row->id,
                    'sku' => $row->first_sku ?: "KZ-{$row->id}",
                    'name' => $row->name,
                    'slug' => $row->slug,
                    'category' => $row->category_name,
                    'material' => $row->material,
                    'stock' => $stock,
                    'min_stock' => 5,
                    'status' => $stock === 0 ? 'Habis' : 'Kritis',
                    'is_active' => (bool) $row->is_active,
                ];
            });

        $latestProducts = Product::with(['category', 'primaryImage', 'images', 'activeVariants'])
            ->orderByDesc('id')
            ->limit(6)
            ->get()
            ->map(function ($prod) {
                $hasActiveVariants = $prod->activeVariants && $prod->activeVariants->isNotEmpty();
                $effectiveStock = $hasActiveVariants
                    ? (int) $prod->activeVariants->sum('stock')
                    : (int) ($prod->stock ?? 0);

                return [
                    'id' => $prod->id,
                    'name' => $prod->name,
                    'slug' => $prod->slug,
                    'base_price' => (float) $prod->base_price,
                    'stock' => $effectiveStock,
                    'is_active' => (bool) $prod->is_active,
                    'image' => $prod->primaryImage?->image_url ?? $prod->images?->first()?->image_url,
                    'category' => $prod->category ? ['id' => $prod->category->id, 'name' => $prod->category->name] : null,
                ];
            });

        $totalProducts = (int) ($productStatsRow->total_products ?? 0);
        $activeProducts = (int) ($productStatsRow->active_products ?? 0);
        $criticalStockCount = (int) ($productStatsRow->critical_stock_count ?? 0);
        $outOfStockCount = (int) ($productStatsRow->out_of_stock_count ?? 0);

        return response()->json([
            'total_orders' => $totalOrders,
            'active_orders' => $activeOrders,
            'total_revenue' => (float) $totalRevenue,
            'status_counts' => $statusCounts,
            'monthly_revenue' => $monthlyRevenue,
            'recent_orders' => $recentOrders,
            'orders_needing_confirmation_count' => $ordersNeedingConfirmationCount,
            'waiting_verification_count' => $waitingVerificationCount,
            'orders_needing_confirmation' => OrderResource::collection($ordersNeedingConfirmation)->resolve(),
            'total_products' => $totalProducts,
            'active_products' => $activeProducts,
            'total_categories' => Category::count(),
            'critical_stock_count' => $criticalStockCount,
            'out_of_stock_count' => $outOfStockCount,
            'low_stock_total_count' => $criticalStockCount + $outOfStockCount,
            'critical_stock_products' => $criticalStockProducts,
            'latest_products' => $latestProducts,
        ]);
    }
}
