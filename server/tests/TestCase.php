<?php

namespace Tests;

use App\Enums\Role;
use App\Models\Company;
use App\Models\Store;
use App\Models\User;
use Database\Seeders\CatalogSeeder;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;

abstract class TestCase extends BaseTestCase
{
    protected User $gm;

    protected User $manager;

    protected User $supervisor;

    protected User $rep;

    protected Company $hijaz;

    protected Store $store;

    /** One full reporting line, the real catalogue, and one store assigned to the rep. */
    protected function seedTeam(): void
    {
        $this->seed(CatalogSeeder::class);
        $this->gm = User::factory()->create(['role' => Role::GeneralManager]);
        $this->manager = User::factory()->create(['role' => Role::Manager, 'manager_id' => $this->gm->id]);
        $this->supervisor = User::factory()->create(['role' => Role::Supervisor, 'manager_id' => $this->manager->id]);
        $this->rep = User::factory()->create(['manager_id' => $this->supervisor->id]);
        $this->hijaz = Company::where('code', 'HJ')->first();
        $this->store = $this->storeFor($this->supervisor, $this->rep);
    }

    protected function storeFor(User $supervisor, User $rep, string $name = 'جهاد مول'): Store
    {
        $store = Store::create(['supervisor_id' => $supervisor->id, 'name' => $name, 'phone' => '0910000000']);
        $store->assignments()->create(['rep_id' => $rep->id, 'company_id' => $this->hijaz->id, 'weekdays' => [0, 1, 2, 3, 4, 5, 6], 'monthly_target' => 4, 'starts_on' => today()]);

        return $store;
    }

    protected function as(User $user): static
    {
        // The guard remembers the previous user between requests of one test.
        $this->app['auth']->forgetGuards();
        $this->flushSession();

        return $this->actingAs($user->fresh(), 'web');
    }

    /** Saves a draft and returns its id. */
    protected function draft(array $items, array $extra = [], ?string $id = null): string
    {
        $id ??= (string) str()->uuid();
        $this->as($this->rep)->putJson("/api/visits/$id", $extra + [
            'store_id' => $this->store->id, 'company_id' => $this->hijaz->id,
            'visited_on' => today()->toDateString(), 'items' => $items,
        ])->assertSuccessful();

        return $id;
    }
}
