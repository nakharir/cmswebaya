<?php

namespace App\Http\Resources\Ecommerce;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class OrderItemResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $imageUrl = null;
        if ($this->relationLoaded('product') && $this->product) {
            $imageUrl = $this->product->primaryImage?->image_url ?? $this->product->images?->first()?->image_url;
        } elseif ($this->product_id) {
            $imageUrl = $this->product?->primaryImage?->image_url ?? $this->product?->images?->first()?->image_url;
        }

        return [
            'id' => $this->id,
            'order_id' => $this->order_id,
            'product_id' => $this->product_id,
            'variant_id' => $this->variant_id,
            'product_name' => $this->product_name,
            'variant_name' => $this->variant_name,
            'sku' => $this->sku,
            'image_url' => $imageUrl,
            'unit_price' => (float) $this->unit_price,
            'weight' => ($this->weight !== null && (int) $this->weight > 0) ? (int) $this->weight : null,
            'quantity' => (int) $this->quantity,
            'subtotal' => (float) $this->subtotal,
            'is_reviewed' => $this->relationLoaded('review') ? $this->review !== null : false,
            'review' => $this->whenLoaded('review', function () {
                return $this->review ? new ProductReviewResource($this->review) : null;
            }),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
