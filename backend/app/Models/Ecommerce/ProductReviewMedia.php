<?php

namespace App\Models\Ecommerce;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Facades\Storage;

class ProductReviewMedia extends Model
{
    use HasFactory;

    protected $table = 'product_review_media';

    const TYPE_IMAGE = 'image';
    const TYPE_VIDEO = 'video';

    protected $fillable = [
        'review_id',
        'media_type',
        'file_path',
        'mime_type',
        'file_size',
    ];

    protected $casts = [
        'review_id' => 'integer',
        'file_size' => 'integer',
    ];

    protected static function booted(): void
    {
        static::deleting(function (ProductReviewMedia $media) {
            if ($media->file_path && Storage::disk('public')->exists($media->file_path)) {
                Storage::disk('public')->delete($media->file_path);
            }
        });
    }

    public function review(): BelongsTo
    {
        return $this->belongsTo(ProductReview::class, 'review_id');
    }

    public function getUrlAttribute(): string
    {
        return '/storage/' . ltrim($this->file_path, '/');
    }
}
