<?php

namespace App\Models;

use App\Enums\Role;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Spatie\Permission\Traits\HasRoles;

#[Fillable(['name', 'username', 'phone', 'password', 'manager_id', 'is_active'])]
#[Hidden(['password', 'remember_token', 'roles'])]
class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasFactory, HasRoles, Notifiable;

    protected $attributes = ['is_active' => true];

    protected function casts(): array
    {
        return ['password' => 'hashed', 'is_active' => 'boolean'];
    }

    public function manager(): BelongsTo
    {
        return $this->belongsTo(self::class, 'manager_id');
    }

    public function team(): HasMany
    {
        return $this->hasMany(self::class, 'manager_id');
    }

    public function assignments(): HasMany
    {
        return $this->hasMany(Assignment::class, 'rep_id');
    }

    /** Every account holds exactly one role. */
    public function getRoleAttribute(): Role
    {
        return Role::from($this->roles->sole()->name);
    }

    /** Users the viewer may see: their own reporting line, or everyone for the general manager. */
    public function scopeVisibleTo(Builder $query, User $viewer): void
    {
        match ($viewer->role) {
            Role::GeneralManager => null,
            Role::Manager => $query->where(fn ($q) => $q->where('manager_id', $viewer->id)
                ->orWhereIn('manager_id', self::select('id')->where('manager_id', $viewer->id))),
            Role::Supervisor => $query->where('manager_id', $viewer->id),
            Role::Rep => $query->whereKey($viewer->id),
        };
    }
}
