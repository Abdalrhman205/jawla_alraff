<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['visit_id', 'product_id', 'is_available', 'box_qty', 'carton_qty', 'expires_on', 'note'])]
class VisitItem extends Model
{
    protected function casts(): array
    {
        return ['is_available' => 'boolean', 'expires_on' => 'date:Y-m-d'];
    }

    public function visit(): BelongsTo
    {
        return $this->belongsTo(Visit::class);
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }
}
