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

    public function test_only_the_general_manager_creates_accounts_and_the_reporting_line_is_checked(): void
    {
        $new = ['name' => 'مندوب جديد', 'username' => 'rep_new', 'password' => 'long-enough', 'role' => 'rep', 'manager_id' => $this->supervisor->id];
        foreach ([$this->rep, $this->supervisor, $this->manager] as $user) {
            $this->as($user)->postJson('/api/users', $new)->assertForbidden();
        }
        $this->as($this->gm)->postJson('/api/users', ['manager_id' => $this->manager->id] + $new)->assertJsonValidationErrors('manager_id');
        $this->as($this->gm)->postJson('/api/users', $new)->assertCreated();
        $this->assertNotSame('long-enough', User::firstWhere('username', 'rep_new')->password);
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
