<?php

namespace App\Http\Resources\Ecommerce;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ProductReviewResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $customerName = $this->user?->name ?? 'Pelanggan';

        return [
            'id' => $this->id,
            'product_id' => $this->product_id,
            'order_item_id' => $this->order_item_id,
            'rating' => $this->rating !== null ? (int) $this->rating : null,
            'comment' => $this->comment,
            'customer_name' => self::maskCustomerName($customerName),
            'variant_name' => $this->whenLoaded('orderItem', fn () => $this->orderItem?->variant_name),
            'product_name' => $this->whenLoaded('product', fn () => $this->product?->name),
            'media' => ProductReviewMediaResource::collection($this->whenLoaded('media')),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }

    /**
     * Mask customer name for public display privacy (e.g. "Siti Aminah" -> "S*** A***").
     */
    public static function maskCustomerName(string $name): string
    {
        $trimmed = trim($name);
        if ($trimmed === '') {
            return 'Pelanggan';
        }

        $parts = preg_split('/\s+/', $trimmed) ?: [];
        $masked = array_map(function (string $part) {
            $length = mb_strlen($part);
            if ($length <= 1) {
                return $part . '***';
            }

            return mb_substr($part, 0, 1) . '***';
        }, $parts);

        return implode(' ', $masked);
    }
}
