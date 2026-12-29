<?php

use App\Enums\Role;
use Illuminate\Database\Migrations\Migration;
use Spatie\Permission\Models\Role as RoleModel;

return new class extends Migration
{
    public function up(): void
    {
        foreach (Role::cases() as $role) {
            RoleModel::findOrCreate($role->value, 'web');
        }
    }

    public function down(): void
    {
        RoleModel::whereIn('name', array_column(Role::cases(), 'value'))->delete();
    }
};
