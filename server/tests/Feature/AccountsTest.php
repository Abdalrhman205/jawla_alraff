<?php

namespace Tests\Feature;

use App\Enums\Role;
use App\Models\Company;
use App\Models\Product;
use App\Models\User;
use Database\Seeders\CatalogSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class AccountsTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seedTeam();
        $this->withHeader('Referer', 'http://localhost');
    }

    public function test_each_role_logs_in_and_gets_its_own_profile(): void
    {
        foreach ([$this->rep, $this->supervisor, $this->manager, $this->gm] as $user) {
            $this->postJson('/api/login', ['username' => $user->username, 'password' => 'password'])
                ->assertOk()->assertJson(['id' => $user->id, 'role' => $user->role->value])->assertJsonMissingPath('password');
            $this->getJson('/api/me')->assertOk()->assertJsonPath('id', $user->id);
            $this->postJson('/api/logout')->assertNoContent();
            $this->app['auth']->forgetGuards();
            $this->getJson('/api/me')->assertUnauthorized();
        }
    }

    public function test_wrong_password_and_suspended_account_are_refused(): void
    {
        $this->postJson('/api/login', ['username' => $this->rep->username, 'password' => 'wrong'])->assertUnprocessable();
        $this->rep->update(['is_active' => false]);
        $this->postJson('/api/login', ['username' => $this->rep->username, 'password' => 'password'])->assertUnprocessable();
        $this->as($this->rep)->getJson('/api/me')->assertForbidden();
    }

    public function test_changing_the_password_keeps_the_user_signed_in(): void
    {
        $login = fn (string $password) => $this->postJson('/api/login', ['username' => $this->rep->username, 'password' => $password]);
        $login('password')->assertOk();
        $change = ['password' => 'new-password', 'password_confirmation' => 'new-password'];
        $this->putJson('/api/me/password', ['current_password' => 'wrong'] + $change)->assertUnprocessable();
        $this->putJson('/api/me/password', ['current_password' => 'password'] + $change)->assertNoContent();
        $this->app['auth']->forgetGuards();
        $this->getJson('/api/me')->assertOk();
        $this->postJson('/api/logout')->assertNoContent();
        $login('password')->assertUnprocessable();
        $login('new-password')->assertOk();
    }

    public function test_login_attempts_are_limited(): void
    {
        for ($i = 0; $i < 5; $i++) {
            $this->postJson('/api/login', ['username' => 'x', 'password' => 'y'])->assertUnprocessable();
        }
        $this->postJson('/api/login', ['username' => 'x', 'password' => 'y'])->assertTooManyRequests();
    }

    public function test_each_level_adds_and_corrects_only_the_accounts_below_it(): void
    {
        $new = fn (string $username, string $role, ?int $manager = null) => ['name' => 'جديد', 'username' => $username, 'password' => 'long-enough', 'role' => $role, 'manager_id' => $manager];
        $stranger = User::factory()->role(Role::Supervisor)->create(['manager_id' => User::factory()->role(Role::Manager)->create(['manager_id' => $this->gm->id])->id]);
        $theirs = User::factory()->role(Role::Rep)->create(['manager_id' => $stranger->id]);

        $this->as($this->rep)->postJson('/api/users', $new('a1', 'rep', $this->supervisor->id))->assertForbidden();
        // Always under themselves, whatever the request says.
        $this->as($this->supervisor)->postJson('/api/users', $new('a2', 'rep', $stranger->id))->assertCreated()->assertJsonPath('manager_id', $this->supervisor->id);
        $this->as($this->manager)->postJson('/api/users', $new('a3', 'supervisor'))->assertCreated()->assertJsonPath('manager_id', $this->manager->id);
        $this->as($this->manager)->postJson('/api/users', $new('a4', 'rep', $this->supervisor->id))->assertCreated();
        $this->as($this->manager)->postJson('/api/users', $new('a5', 'rep', $stranger->id))->assertJsonValidationErrors('manager_id');
        foreach ([[$this->supervisor, 'supervisor'], [$this->supervisor, 'general_manager'], [$this->manager, 'manager'], [$this->manager, 'general_manager']] as [$user, $role]) {
            $this->as($user)->postJson('/api/users', $new('a6', $role, $this->gm->id))->assertJsonValidationErrors('role');
        }
        $this->as($this->gm)->postJson('/api/users', $new('a7', 'rep', $this->manager->id))->assertJsonValidationErrors('manager_id');
        $this->as($this->gm)->postJson('/api/users', $new('a8', 'manager', $this->gm->id))->assertCreated();
        $this->assertNotSame('long-enough', User::firstWhere('username', 'a8')->password);

        $body = fn (User $u, array $change = []) => $change + $u->only('name', 'username', 'role', 'manager_id');
        $this->as($this->supervisor)->putJson("/api/users/{$this->rep->id}", $body($this->rep, ['name' => 'اسم آخر']))->assertOk();
        $this->as($this->supervisor)->putJson("/api/users/{$this->rep->id}", $body($this->rep, ['role' => 'manager']))->assertJsonValidationErrors('role');
        foreach ([[$this->supervisor, $theirs], [$this->supervisor, $this->supervisor], [$this->supervisor, $this->gm], [$this->manager, $theirs], [$this->manager, $this->manager], [$this->manager, $this->gm]] as [$user, $target]) {
            $this->as($user)->putJson("/api/users/{$target->id}", $body($target, ['password' => 'taken-over']))->assertNotFound();
        }
    }

    public function test_a_new_password_from_the_general_manager_ends_the_old_sessions(): void
    {
        DB::table('sessions')->insert(['id' => 'old', 'user_id' => $this->rep->id, 'payload' => '', 'last_activity' => time()]);
        $body = $this->rep->only('name', 'username', 'role', 'manager_id');
        $this->as($this->gm)->putJson("/api/users/{$this->rep->id}", $body)->assertOk();
        $this->assertDatabaseHas('sessions', ['id' => 'old']);
        $this->as($this->gm)->putJson("/api/users/{$this->rep->id}", $body + ['password' => 'another-one'])->assertOk()->assertJsonMissingPath('password');
        $this->assertDatabaseMissing('sessions', ['id' => 'old']);
    }

    public function test_a_rep_with_stores_or_a_supervisor_with_a_team_cannot_be_moved_away(): void
    {
        $other = User::factory()->role(Role::Supervisor)->create(['manager_id' => $this->manager->id]);
        $body = fn (User $u, array $change) => $change + $u->only('name', 'username', 'role', 'manager_id');
        $this->as($this->gm)->putJson("/api/users/{$this->rep->id}", $body($this->rep, ['manager_id' => $other->id]))->assertJsonValidationErrors('manager_id');
        $this->as($this->gm)->putJson("/api/users/{$this->supervisor->id}", $body($this->supervisor, ['is_active' => false]))->assertJsonValidationErrors('role');
        $this->as($this->gm)->putJson("/api/users/{$this->rep->id}", $body($this->rep, ['name' => 'اسم جديد']))->assertOk();
    }

    public function test_user_lists_follow_the_reporting_line(): void
    {
        User::factory()->role(Role::Supervisor)->create(['manager_id' => User::factory()->role(Role::Manager)->create(['manager_id' => $this->gm->id])->id]);
        $this->as($this->supervisor)->getJson('/api/users')->assertJsonCount(1);
        $this->as($this->manager)->getJson('/api/users')->assertJsonCount(2);
        $this->as($this->gm)->getJson('/api/users')->assertJsonCount(6);
        $this->as($this->rep)->getJson('/api/users')->assertForbidden();
    }

    public function test_catalogue_has_159_items_and_reseeding_keeps_edits(): void
    {
        $this->assertSame(64, Company::firstWhere('code', 'HJ')->products()->count());
        $this->assertSame(95, Company::firstWhere('code', 'NW')->products()->count());
        foreach (Product::whereNotNull('image_path')->pluck('image_path') as $path) {
            $this->assertFileExists(public_path($path));
        }

        Product::firstWhere('code', 'HJ-0001')->update(['name' => 'اسم معدّل']);
        $this->seed(CatalogSeeder::class);
        $this->assertSame(159, Product::count());
        $this->assertSame('اسم معدّل', Product::firstWhere('code', 'HJ-0001')->name);
    }

    public function test_rep_sees_only_assigned_companies_and_new_items_get_the_next_code(): void
    {
        $this->as($this->rep)->getJson('/api/products')->assertJsonCount(1)->assertJsonPath('0.code', 'HJ');
        $item = ['company_id' => $this->hijaz->id, 'category_id' => $this->hijaz->categories()->first()->id, 'name' => 'صنف جديد'];
        $this->as($this->rep)->postJson('/api/products', $item)->assertForbidden();
        $this->as($this->supervisor)->postJson('/api/products', $item)->assertCreated()->assertJsonPath('code', 'HJ-0065');
    }
}
