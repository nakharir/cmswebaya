<?php

namespace App\Http\Controllers\Ecommerce;

use App\Http\Controllers\Controller;
use App\Http\Resources\Ecommerce\OrderResource;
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
     * Dashboard statistics for admin.
     */
    public function dashboardStats(): JsonResponse
    {
        // Order counts by status
        $statusCounts = Order::selectRaw('status, COUNT(*) as count')
            ->groupBy('status')
            ->pluck('count', 'status');

        $totalOrders = Order::count();
        $activeOrders = Order::whereIn('status', ['pending', 'confirmed', 'processing', 'shipped'])->count();

        // Revenue: sum of total for orders with payment_status = 'paid'
        $totalRevenue = Order::where('payment_status', 'paid')->sum('total');

        // Monthly revenue (last 12 months)
        $monthlyRevenue = Order::selectRaw("DATE_FORMAT(created_at, '%Y-%m') as month, SUM(total) as revenue")
            ->where('payment_status', 'paid')
            ->where('created_at', '>=', now()->subMonths(12)->startOfMonth())
            ->groupByRaw("DATE_FORMAT(created_at, '%Y-%m')")
            ->orderBy('month')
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

        return response()->json([
            'total_orders' => $totalOrders,
            'active_orders' => $activeOrders,
            'total_revenue' => (float) $totalRevenue,
            'status_counts' => $statusCounts,
            'monthly_revenue' => $monthlyRevenue,
            'recent_orders' => $recentOrders,
        ]);
    }
}
