<?php

namespace App\Http\Resources\Ecommerce;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ProductReviewMediaResource extends JsonResource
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
            'media_type' => $this->media_type,
            'file_path' => $this->file_path,
            'url' => '/storage/' . ltrim($this->file_path, '/'),
            'mime_type' => $this->mime_type,
            'file_size' => (int) $this->file_size,
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
