<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['code', 'company_id', 'category_id', 'name', 'packing', 'image_path', 'image_needs_review', 'is_active', 'sort'])]
class Product extends Model
{
    protected $attributes = ['is_active' => true, 'image_needs_review' => false];

    protected function casts(): array
    {
        return ['image_needs_review' => 'boolean', 'is_active' => 'boolean'];
    }

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class);
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class);
    }
}
