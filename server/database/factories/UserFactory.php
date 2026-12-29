<?php

namespace Database\Factories;

use App\Enums\Role;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<User> */
class UserFactory extends Factory
{
    public function definition(): array
    {
        return [
            'name' => fake()->name(),
            'username' => fake()->unique()->numerify('user######'),
            'password' => 'password',
        ];
    }

    public function configure(): static
    {
        return $this->afterCreating(fn (User $user) => $user->roles()->exists() || $user->assignRole(Role::Rep));
    }

    public function role(Role $role): static
    {
        return $this->afterCreating(fn (User $user) => $user->syncRoles($role));
    }
}
