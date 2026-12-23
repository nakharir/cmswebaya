<?php

namespace App\Http\Resources\Ecommerce;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class CategoryResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'slug' => $this->slug,
            'description' => $this->description,
            'is_active' => (bool) $this->is_active,
            'sort_order' => (int) $this->sort_order,
            'products_count' => $this->when(
                isset($this->products_count) || isset($this->active_products_count),
                $this->products_count ?? $this->active_products_count
            ),
            'preview_image' => $this->whenLoaded('activeProducts', function () {
                foreach ($this->activeProducts as $product) {
                    $imageUrl = $product->primaryImage?->image_url
                        ?? $product->images?->first()?->image_url;
                    if (!empty($imageUrl)) {
                        return $imageUrl;
                    }
                }
                return null;
            }),
        ];
    }
}
