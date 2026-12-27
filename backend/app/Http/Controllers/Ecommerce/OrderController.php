<?php

namespace App\Http\Controllers\Ecommerce;

use App\Exceptions\RajaOngkirException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Ecommerce\CreateOrderRequest;
use App\Http\Resources\Ecommerce\OrderResource;
use App\Models\Ecommerce\CustomerAddress;
use App\Models\Ecommerce\Order;
use App\Models\Ecommerce\Product;
use App\Models\Ecommerce\ProductVariant;
use App\Models\User;
use App\Notifications\NewOrderAdminNotification;
use App\Services\Ecommerce\OrderCancellationService;
use App\Services\Ecommerce\OrderNumberGenerator;
use App\Services\Ecommerce\ShippingRateService;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;

class OrderController extends Controller
{
    protected ShippingRateService $shippingRateService;

    public function __construct(ShippingRateService $shippingRateService)
    {
        $this->shippingRateService = $shippingRateService;
    }

    /**
     * Display a listing of orders for the authenticated customer.
     */
    public function index(Request $request): AnonymousResourceCollection
    {
        $orders = $request->user()
            ->orders()
            ->with(['items.product.primaryImage', 'items.review.media', 'items.review.user', 'customer', 'statusHistories', 'cancelledByUser'])
            ->orderBy('id', 'desc')
            ->get();

        return OrderResource::collection($orders);
    }

    /**
     * Display the specified order for the authenticated customer.
     */
    public function show(Request $request, int $id): OrderResource|JsonResponse
    {
        $order = Order::with(['items.product.primaryImage', 'items.review.media', 'items.review.user', 'customer', 'statusHistories', 'cancelledByUser'])->find($id);

        if (!$order) {
            return response()->json([
                'message' => 'Pesanan tidak ditemukan.',
            ], 404);
        }

        if ((int) $order->customer_id !== (int) $request->user()->id) {
            return response()->json([
                'message' => 'Anda tidak memiliki akses ke pesanan ini.',
            ], 403);
        }

        return new OrderResource($order);
    }

    /**
     * Customer cancels their own order.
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

        if ((int) $order->customer_id !== (int) $request->user()->id) {
            return response()->json([
                'message' => 'Anda tidak memiliki hak akses ke pesanan ini.',
            ], 403);
        }

        $cancellationService = app(OrderCancellationService::class);
        $cancelledOrder = $cancellationService->cancel(
            $order,
            $request->user(),
            'customer',
            $request->input('reason'),
            $request->input('notes')
        );

        return new OrderResource($cancelledOrder);
    }

    /**
     * Customer confirms manual bank transfer.
     */
    public function confirmPayment(Request $request, int $id): JsonResponse|OrderResource
    {
        $order = Order::with(['items.product.primaryImage', 'customer'])->find($id);

        if (!$order) {
            return response()->json([
                'message' => 'Pesanan tidak ditemukan.',
            ], 404);
        }

        if ((int) $order->customer_id !== (int) $request->user()->id) {
            return response()->json([
                'message' => 'Anda tidak memiliki akses ke pesanan ini.',
            ], 403);
        }

        if ($order->payment_status === Order::PAYMENT_STATUS_PAID) {
            return response()->json([
                'message' => 'Pembayaran untuk pesanan ini sudah diverifikasi.',
            ], 422);
        }

        if ($order->payment_status === Order::PAYMENT_STATUS_UNPAID) {
            $order->payment_status = Order::PAYMENT_STATUS_WAITING_VERIFICATION;
            $order->save();
        }

        return new OrderResource($order);
    }

    /**
     * Customer uploads transfer proof image.
     */
    public function uploadTransferProof(Request $request, int $id): JsonResponse|OrderResource
    {
        $order = Order::with(['items.product.primaryImage', 'customer'])->find($id);

        if (!$order) {
            return response()->json(['message' => 'Pesanan tidak ditemukan.'], 404);
        }

        if ((int) $order->customer_id !== (int) $request->user()->id) {
            return response()->json(['message' => 'Anda tidak memiliki akses ke pesanan ini.'], 403);
        }

        if ($order->payment_status === Order::PAYMENT_STATUS_PAID) {
            return response()->json(['message' => 'Pembayaran sudah diverifikasi, tidak dapat upload bukti baru.'], 422);
        }

        $request->validate([
            'transfer_proof' => ['required', 'file', 'mimes:jpg,jpeg,png', 'max:2048'],
        ]);

        // Delete old proof file if it exists
        if ($order->transfer_proof && Storage::disk('public')->exists($order->transfer_proof)) {
            Storage::disk('public')->delete($order->transfer_proof);
        }

        $path = $request->file('transfer_proof')->store('transfer_proofs', 'public');

        $order->transfer_proof = $path;
        $order->payment_status = Order::PAYMENT_STATUS_WAITING_VERIFICATION;
        $order->save();

        return new OrderResource($order);
    }

    /**
     * Store a newly created order in storage.
     */
    public function store(CreateOrderRequest $request): JsonResponse
    {
        $user = $request->user();

        // 1. Resolve Shipping Address (from saved address_id or inline checkout address)
        $address = null;
        if ($request->filled('address_id')) {
            $address = CustomerAddress::find($request->address_id);

            if (!$address) {
                return response()->json([
                    'message' => 'Alamat pengiriman tidak ditemukan.',
                ], 404);
            }

            if ((int) $address->user_id !== (int) $user->id) {
                return response()->json([
                    'message' => 'Anda tidak memiliki hak akses untuk menggunakan alamat ini.',
                ], 403);
            }

            $shippingInfo = [
                'name' => $address->recipient_name,
                'whatsapp' => $address->whatsapp,
                'address' => $address->address,
                'village' => $address->village,
                'kecamatan' => $address->district,
                'city' => $address->city,
                'province' => $address->province,
                'postal_code' => $address->postal_code,
            ];
        } else {
            $shippingInfo = [
                'name' => trim((string) $request->input('shipping_name')),
                'whatsapp' => trim((string) $request->input('shipping_whatsapp')),
                'address' => trim((string) $request->input('shipping_address')),
                'village' => $request->filled('shipping_village') ? trim((string) $request->input('shipping_village')) : null,
                'kecamatan' => trim((string) $request->input('shipping_kecamatan')),
                'city' => trim((string) $request->input('shipping_city')),
                'province' => trim((string) $request->input('shipping_province')),
                'postal_code' => trim((string) $request->input('shipping_postal_code')),
            ];
        }

        // 2. Process Order Atomically inside DB Transaction
        $order = DB::transaction(function () use ($user, $address, $shippingInfo, $request) {
            $itemsInput = $request->input('items', []);

            // Sort non-null variant IDs to lock in deterministic order to prevent race conditions / deadlocks
            $variantIds = collect($itemsInput)
                ->pluck('variant_id')
                ->filter()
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

            // Sort product IDs to lock in deterministic order to prevent race conditions / deadlocks
            $productIds = collect($itemsInput)
                ->pluck('product_id')
                ->filter()
                ->unique()
                ->sort()
                ->values();

            $lockedProducts = collect();
            if ($productIds->isNotEmpty()) {
                $lockedProducts = Product::with('variants')
                    ->whereIn('id', $productIds)
                    ->lockForUpdate()
                    ->get()
                    ->keyBy('id');
            }

            $orderSubtotal = 0;
            $totalOrderWeight = 0;
            $shippingRateTotalWeight = 0;
            $preparedItems = [];

            foreach ($itemsInput as $item) {
                $productId = $item['product_id'];
                $variantId = $item['variant_id'] ?? null;
                $requestedQty = (int) $item['quantity'];

                // Validate Product
                $product = $lockedProducts->get($productId) ?? Product::with('variants')->lockForUpdate()->find($productId);
                if (!$product) {
                    throw new HttpResponseException(response()->json([
                        'message' => "Produk dengan ID {$productId} tidak ditemukan.",
                    ], 404));
                }

                if (!$product->is_active) {
                    throw new HttpResponseException(response()->json([
                        'message' => "Produk '{$product->name}' sedang tidak aktif.",
                    ], 422));
                }

                $hasVariants = $product->variants->isNotEmpty();

                if ($hasVariants) {
                    if (!$variantId) {
                        throw new HttpResponseException(response()->json([
                            'message' => "Produk '{$product->name}' memiliki varian, silakan pilih salah satu varian.",
                        ], 422));
                    }

                    // Validate Variant
                    $variant = $lockedVariants->get($variantId);
                    if (!$variant) {
                        throw new HttpResponseException(response()->json([
                            'message' => "Varian dengan ID {$variantId} tidak ditemukan.",
                        ], 404));
                    }

                    if ((int) $variant->product_id !== (int) $product->id) {
                        throw new HttpResponseException(response()->json([
                            'message' => "Varian '{$variant->name}' bukan merupakan varian dari produk '{$product->name}'.",
                        ], 422));
                    }

                    if (!$variant->is_active) {
                        throw new HttpResponseException(response()->json([
                            'message' => "Varian '{$variant->name}' sedang tidak aktif.",
                        ], 422));
                    }

                    // Validate Stock
                    if ($variant->stock < $requestedQty) {
                        throw new HttpResponseException(response()->json([
                            'message' => "Stok tidak mencukupi untuk varian '{$variant->name}'. Stok tersedia: {$variant->stock}, diminta: {$requestedQty}.",
                        ], 422));
                    }

                    // Calculate Server-Side Unit Price & Subtotal
                    $unitPrice = $variant->price !== null
                        ? (float) $variant->price
                        : (float) $product->base_price;

                    // Determine Item Weight (actual product/variant weight for order record, fallback for courier rate calculation)
                    $rateUnitWeight = $variant->effective_weight;
                    $unitWeight = ($variant->weight !== null && $variant->weight > 0)
                        ? (int) $variant->weight
                        : (($product->weight !== null && $product->weight > 0) ? (int) $product->weight : 0);

                    $itemSubtotal = round($unitPrice * $requestedQty, 2);
                    $orderSubtotal += $itemSubtotal;
                    $totalOrderWeight += ($unitWeight * $requestedQty);
                    $shippingRateTotalWeight += ($rateUnitWeight * $requestedQty);

                    // Decrement Stock
                    $variant->stock -= $requestedQty;
                    $variant->save();

                    // Prepare Snapshot Data for Order Item
                    $preparedItems[] = [
                        'product_id' => $product->id,
                        'variant_id' => $variant->id,
                        'product_name' => $product->name,
                        'variant_name' => $variant->name,
                        'sku' => $variant->sku,
                        'unit_price' => $unitPrice,
                        'weight' => $unitWeight,
                        'quantity' => $requestedQty,
                        'subtotal' => $itemSubtotal,
                    ];
                } else {
                    if ($variantId) {
                        throw new HttpResponseException(response()->json([
                            'message' => "Produk '{$product->name}' tidak memiliki varian.",
                        ], 422));
                    }

                    // Validate Stock for non-variant product
                    if ($product->stock < $requestedQty) {
                        throw new HttpResponseException(response()->json([
                            'message' => "Stok tidak mencukupi untuk produk '{$product->name}'. Stok tersedia: {$product->stock}, diminta: {$requestedQty}.",
                        ], 422));
                    }

                    // Calculate Server-Side Unit Price & Subtotal
                    $unitPrice = (float) $product->base_price;
                    $unitWeight = ($product->weight !== null && $product->weight > 0)
                        ? (int) $product->weight
                        : 0;
                    $rateUnitWeight = $unitWeight > 0
                        ? $unitWeight
                        : ShippingRateService::DEFAULT_ITEM_WEIGHT_GRAMS;

                    $itemSubtotal = round($unitPrice * $requestedQty, 2);
                    $orderSubtotal += $itemSubtotal;
                    $totalOrderWeight += ($unitWeight * $requestedQty);
                    $shippingRateTotalWeight += ($rateUnitWeight * $requestedQty);

                    // Decrement Stock
                    $product->stock -= $requestedQty;
                    $product->save();

                    // Prepare Snapshot Data without variant
                    $preparedItems[] = [
                        'product_id' => $product->id,
                        'variant_id' => null,
                        'product_name' => $product->name,
                        'variant_name' => null,
                        'sku' => null,
                        'unit_price' => $unitPrice,
                        'weight' => $unitWeight,
                        'quantity' => $requestedQty,
                        'subtotal' => $itemSubtotal,
                    ];
                }
            }

            // 3. Resolve Courier & Service with Server-side Rate Calculation
            $courierInput = $request->input('shipping_courier');
            if (!$courierInput) {
                $rawMethod = strtolower($request->input('shipping_method', ''));
                if (str_contains($rawMethod, 'jne')) {
                    $courierInput = 'jne';
                } elseif (str_contains($rawMethod, 'jnt') || str_contains($rawMethod, 'j&t')) {
                    $courierInput = 'jnt';
                } else {
                    $courierInput = $rawMethod;
                }
            }

            $serviceInput = $request->input('shipping_service');

            // Strictly calculate shipping cost on backend via RajaOngkir (never trust frontend shipping_cost or total)
            try {
                $rateCalc = $this->shippingRateService->calculateExactRate(
                    (string) $shippingInfo['province'],
                    $courierInput,
                    $serviceInput,
                    $shippingRateTotalWeight,
                    $shippingInfo['city'],
                    $shippingInfo['postal_code'],
                    $shippingInfo['village'],
                    $shippingInfo['kecamatan'],
                    $address
                );
            } catch (RajaOngkirException $e) {
                throw new HttpResponseException(response()->json([
                    'message' => $e->getMessage(),
                    'error_code' => $e->getErrorCode(),
                ], $e->getStatusCode()));
            }

            $shippingCost = (float) $rateCalc['cost'];

            if ($request->filled('expected_shipping_cost')) {
                $expectedCost = (float) $request->input('expected_shipping_cost');
                if (abs($shippingCost - $expectedCost) > 0.01) {
                    throw new HttpResponseException(response()->json([
                        'message' => 'Tarif ongkos kirim telah berubah. Silakan periksa kembali tarif terbaru sebelum membuat pesanan.',
                        'error_code' => 'SHIPPING_RATE_CHANGED',
                        'updated_rate' => $rateCalc,
                    ], 409));
                }
            }

            $orderTotal = round($orderSubtotal + $shippingCost, 2);

            // Generate Sequential Order Number: KREZOEMA-YYYYMMDD-XXXX (atomic, concurrency-safe)
            $orderNumber = OrderNumberGenerator::generate();

            $rawPaymentMethod = $request->input('payment_method');
            $normalizedPaymentMethod = $rawPaymentMethod
                ? (in_array(strtoupper((string) $rawPaymentMethod), ['BRI', 'SEABANK', 'BCA'], true)
                    ? strtoupper((string) $rawPaymentMethod)
                    : $rawPaymentMethod)
                : 'manual_transfer';

            // Create Order with Shipping Snapshot
            $orderPayload = [
                'customer_id' => $user->id,
                'order_number' => $orderNumber,
                'status' => 'pending',
                'payment_status' => Order::PAYMENT_STATUS_UNPAID,
                'payment_method' => $normalizedPaymentMethod,
                'shipping_method' => $rateCalc['shipping_method'],
                'shipping_courier' => $rateCalc['courier_name'],
                'shipping_service' => $rateCalc['service_name'],
                'shipping_etd' => $rateCalc['etd'],
                'shipping_name' => $shippingInfo['name'],
                'shipping_whatsapp' => $shippingInfo['whatsapp'],
                'shipping_address' => $shippingInfo['address'],
                'shipping_kecamatan' => $shippingInfo['kecamatan'],
                'shipping_city' => $shippingInfo['city'],
                'shipping_province' => $shippingInfo['province'],
                'shipping_postal_code' => $shippingInfo['postal_code'],
                'total_weight' => $totalOrderWeight,
                'notes' => $request->notes,
                'subtotal' => $orderSubtotal,
                'shipping_cost' => $shippingCost,
                'total' => $orderTotal,
            ];

            if (Schema::hasColumn('ecommerce_orders', 'shipping_courier_code')) {
                $orderPayload['shipping_courier_code'] = $rateCalc['courier'];
            }
            if (Schema::hasColumn('ecommerce_orders', 'shipping_service_code')) {
                $orderPayload['shipping_service_code'] = $rateCalc['service_code'];
            }
            if (Schema::hasColumn('ecommerce_orders', 'shipping_destination_id')) {
                $orderPayload['shipping_destination_id'] = $rateCalc['destination_id'] ?? null;
            }

            $order = Order::create($orderPayload);

            // Create Order Items with weight snapshot
            foreach ($preparedItems as $itemRecord) {
                $order->items()->create($itemRecord);
            }

            return $order;
        });

        // 3. Dispatch Notification to Admin users (Status 1 SuperAdmin & Status 2 Admin)
        // Strictly prevent duplicate notifications for the same order
        try {
            $admins = User::whereIn('status', [1, 2])->get();
            foreach ($admins as $admin) {
                $alreadyNotified = $admin->notifications()
                    ->where(function ($query) use ($order) {
                        $query->where('data->order_id', (int) $order->id)
                              ->orWhere('data->order_number', $order->order_number);
                    })
                    ->exists();

                if (!$alreadyNotified) {
                    $admin->notify(new NewOrderAdminNotification($order));
                }
            }
        } catch (\Throwable $e) {
            Log::error('Gagal mengirim notifikasi pesanan ke admin: ' . $e->getMessage(), [
                'order_id' => $order->id,
                'order_number' => $order->order_number,
            ]);
        }

        return (new OrderResource($order->load(['items', 'customer'])))
            ->response()
            ->setStatusCode(201);
    }
}
