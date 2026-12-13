<?php

namespace App\Http\Controllers\Ecommerce;

use App\Http\Controllers\Controller;
use App\Http\Resources\Ecommerce\ProductReviewResource;
use App\Models\Ecommerce\Order;
use App\Models\Ecommerce\OrderItem;
use App\Models\Ecommerce\Product;
use App\Models\Ecommerce\ProductReview;
use App\Models\Ecommerce\ProductReviewMedia;
use App\Services\Ecommerce\ReviewMediaService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;

class ProductReviewController extends Controller
{
    public function __construct(
        protected ReviewMediaService $mediaService
    ) {}

    /**
     * Public: Get paginated reviews and rating statistics for a product by slug.
     */
    public function indexByProduct(Request $request, string $slug): AnonymousResourceCollection|JsonResponse
    {
        $product = Product::query()
            ->where('slug', $slug)
            ->active()
            ->first();

        if (!$product) {
            return response()->json([
                'message' => 'Produk tidak ditemukan.',
            ], 404);
        }

        $perPage = max(1, min(20, (int) $request->input('per_page', 5)));

        $reviews = ProductReview::query()
            ->where('product_id', $product->id)
            ->with(['user', 'orderItem', 'media'])
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->paginate($perPage);

        $stats = $this->computeProductRatingStats($product->id);

        return ProductReviewResource::collection($reviews)->additional([
            'stats' => $stats,
        ]);
    }

    /**
     * Public: Get rating statistics for a product by slug.
     */
    public function statsByProduct(string $slug): JsonResponse
    {
        $product = Product::query()
            ->where('slug', $slug)
            ->active()
            ->first();

        if (!$product) {
            return response()->json([
                'message' => 'Produk tidak ditemukan.',
            ], 404);
        }

        return response()->json([
            'data' => $this->computeProductRatingStats($product->id),
        ]);
    }

    /**
     * Customer: Get authenticated customer's own reviews.
     */
    public function myReviews(Request $request): AnonymousResourceCollection
    {
        $perPage = max(1, min(20, (int) $request->input('per_page', 10)));

        $reviews = ProductReview::query()
            ->where('user_id', $request->user()->id)
            ->with(['user', 'product', 'orderItem', 'media'])
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->paginate($perPage);

        return ProductReviewResource::collection($reviews);
    }

    /**
     * Customer: Check whether a specific order item has already been reviewed.
     */
    public function orderItemStatus(Request $request, int $orderItemId): JsonResponse
    {
        $orderItem = OrderItem::with(['order', 'review.user', 'review.media'])->find($orderItemId);

        if (!$orderItem || !$orderItem->order) {
            return response()->json([
                'message' => 'Item pesanan tidak ditemukan.',
            ], 404);
        }

        if ((int) $orderItem->order->customer_id !== (int) $request->user()->id) {
            return response()->json([
                'message' => 'Anda tidak memiliki akses ke item pesanan ini.',
            ], 403);
        }

        $isDelivered = $this->isOrderDelivered($orderItem->order);
        $reviewed = $orderItem->review !== null;

        return response()->json([
            'data' => [
                'order_item_id' => $orderItem->id,
                'product_id' => $orderItem->product_id,
                'reviewed' => $reviewed,
                'can_review' => $isDelivered && !$reviewed && $orderItem->product_id !== null,
                'review' => $reviewed ? new ProductReviewResource($orderItem->review) : null,
            ],
        ]);
    }

    /**
     * Customer: Create a review for a delivered order item.
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'order_item_id' => ['required', 'integer'],
            'product_id' => ['nullable', 'integer'],
            'rating' => ['nullable', 'integer', 'min:1', 'max:5'],
            'comment' => ['nullable', 'string', 'max:2000'],
        ], [
            'order_item_id.required' => 'Item pesanan wajib dipilih.',
            'order_item_id.integer' => 'ID item pesanan tidak valid.',
            'rating.integer' => 'Rating harus berupa angka 1 sampai 5.',
            'rating.min' => 'Rating minimal 1 bintang.',
            'rating.max' => 'Rating maksimal 5 bintang.',
            'comment.max' => 'Komentar maksimal 2000 karakter.',
        ]);

        $rating = isset($validated['rating']) ? (int) $validated['rating'] : null;
        $rawComment = $validated['comment'] ?? null;
        $comment = $rawComment !== null ? trim($rawComment) : null;
        if ($comment === '') {
            $comment = null;
        }

        $uploadedFiles = $this->collectUploadedMedia($request);

        if ($rating === null && $comment === null && count($uploadedFiles) === 0) {
            return response()->json([
                'message' => 'Ulasan tidak boleh kosong. Berikan minimal rating, komentar, atau foto/video.',
            ], 422);
        }

        $orderItem = OrderItem::with(['order', 'review'])->find((int) $validated['order_item_id']);

        if (!$orderItem || !$orderItem->order) {
            return response()->json([
                'message' => 'Item pesanan tidak ditemukan.',
            ], 404);
        }

        if ((int) $orderItem->order->customer_id !== (int) $request->user()->id) {
            return response()->json([
                'message' => 'Anda tidak memiliki hak untuk mengulas item pesanan ini.',
            ], 403);
        }

        if (!$this->isOrderDelivered($orderItem->order)) {
            return response()->json([
                'message' => 'Ulasan hanya dapat diberikan setelah pesanan diterima (status Selesai).',
            ], 422);
        }

        if (!$orderItem->product_id) {
            return response()->json([
                'message' => 'Produk pada item pesanan ini sudah tidak tersedia.',
            ], 422);
        }

        if (isset($validated['product_id']) && (int) $validated['product_id'] !== (int) $orderItem->product_id) {
            return response()->json([
                'message' => 'Produk yang diulas tidak sesuai dengan item pesanan.',
            ], 422);
        }

        if ($orderItem->review !== null) {
            return response()->json([
                'message' => 'Item pesanan ini sudah pernah diulas.',
            ], 422);
        }

        // Validate all uploaded media files (MIME, image integrity, video duration <= 60s, max 5 files)
        $validatedMedia = $this->mediaService->validateFiles($uploadedFiles);

        // Store files on disk; clean up automatically if DB transaction fails
        $storedMedia = $this->mediaService->storeFiles($validatedMedia);

        try {
            $review = DB::transaction(function () use ($request, $orderItem, $rating, $comment, $storedMedia) {
                $lockedItem = OrderItem::with('review')->lockForUpdate()->find($orderItem->id);
                if (!$lockedItem) {
                    throw new \RuntimeException('Item pesanan tidak ditemukan.');
                }
                if ($lockedItem->review !== null) {
                    throw new \DomainException('Item pesanan ini sudah pernah diulas.');
                }

                $review = ProductReview::create([
                    'user_id' => $request->user()->id,
                    'product_id' => $lockedItem->product_id,
                    'order_item_id' => $lockedItem->id,
                    'rating' => $rating,
                    'comment' => $comment,
                ]);

                foreach ($storedMedia as $mediaData) {
                    ProductReviewMedia::create([
                        'review_id' => $review->id,
                        'media_type' => $mediaData['media_type'],
                        'file_path' => $mediaData['file_path'],
                        'mime_type' => $mediaData['mime_type'],
                        'file_size' => $mediaData['file_size'],
                    ]);
                }

                return $review;
            });
        } catch (\DomainException $e) {
            $this->mediaService->cleanupPaths(array_column($storedMedia, 'file_path'));
            return response()->json([
                'message' => $e->getMessage(),
            ], 422);
        } catch (\Throwable $e) {
            $this->mediaService->cleanupPaths(array_column($storedMedia, 'file_path'));
            return response()->json([
                'message' => 'Terjadi kesalahan saat menyimpan ulasan. Silakan coba lagi.',
            ], 500);
        }

        $review->load(['user', 'orderItem', 'media']);

        return (new ProductReviewResource($review))
            ->response()
            ->setStatusCode(201);
    }

    protected function isOrderDelivered(Order $order): bool
    {
        return in_array(strtolower((string) $order->status), [Order::STATUS_COMPLETED, 'delivered'], true);
    }

    /**
     * Collect uploaded files from `media`, `images`, or `videos` form fields.
     *
     * @return UploadedFile[]
     */
    protected function collectUploadedMedia(Request $request): array
    {
        $files = [];

        foreach (['media', 'images', 'videos'] as $field) {
            $input = $request->file($field);
            if ($input instanceof UploadedFile) {
                $files[] = $input;
            } elseif (is_array($input)) {
                foreach ($input as $item) {
                    if ($item instanceof UploadedFile) {
                        $files[] = $item;
                    }
                }
            }
        }

        return $files;
    }

    /**
     * Compute rating statistics for a product (excluding reviews without rating from average).
     *
     * @return array<string, mixed>
     */
    protected function computeProductRatingStats(int $productId): array
    {
        $totalReviews = ProductReview::where('product_id', $productId)->count();

        $ratingAggregate = ProductReview::where('product_id', $productId)
            ->whereNotNull('rating')
            ->selectRaw('COUNT(*) as rated_count, AVG(rating) as average_rating')
            ->first();

        $ratedCount = (int) ($ratingAggregate->rated_count ?? 0);
        $averageRating = $ratedCount > 0 && $ratingAggregate->average_rating !== null
            ? round((float) $ratingAggregate->average_rating, 1)
            : null;

        $distributionRows = ProductReview::where('product_id', $productId)
            ->whereNotNull('rating')
            ->selectRaw('rating, COUNT(*) as total')
            ->groupBy('rating')
            ->pluck('total', 'rating');

        $distribution = [
            '5' => (int) ($distributionRows->get(5, 0)),
            '4' => (int) ($distributionRows->get(4, 0)),
            '3' => (int) ($distributionRows->get(3, 0)),
            '2' => (int) ($distributionRows->get(2, 0)),
            '1' => (int) ($distributionRows->get(1, 0)),
        ];

        return [
            'average_rating' => $averageRating,
            'rated_count' => $ratedCount,
            'total_reviews' => $totalReviews,
            'distribution' => $distribution,
        ];
    }
}
