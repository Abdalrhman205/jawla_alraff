<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['id', 'visit_id', 'product_id', 'path'])]
class VisitPhoto extends Model
{
    use HasUuids;

    protected $hidden = ['path'];

    public function visit(): BelongsTo
    {
        return $this->belongsTo(Visit::class);
    }
}
