<?php

namespace Database\Seeders;

use App\Enums\Role;
use App\Models\Company;
use App\Models\Store;
use App\Models\User;
use Illuminate\Database\Seeder;

/** Local development only. Every account's password is "password". */
class DemoSeeder extends Seeder
{
    public function run(): void
    {
        $account = fn (string $username, string $name, Role $role, ?User $manager = null) => User::firstOrCreate(
            ['username' => $username],
            ['name' => $name, 'manager_id' => $manager?->id, 'password' => 'password'],
        )->syncRoles($role);
        $gm = $account('gm1', 'مدير عام تجريبي', Role::GeneralManager);
        $manager = $account('mgr1', 'مدير تجريبي', Role::Manager, $gm);
        $supervisor = $account('sup1', 'مشرف تجريبي', Role::Supervisor, $manager);
        $rep = $account('rep1', 'مندوب تجريبي', Role::Rep, $supervisor);
        $company = Company::where('code', 'HJ')->firstOrFail();

        foreach (['جهاد مول', 'مماش', 'مول طرابلس', 'سوق الكريمية', 'سوق الشاطئ', 'قرجي', 'سوق النخيل'] as $name) {
            $store = Store::firstOrCreate(['name' => $name, 'supervisor_id' => $supervisor->id], ['market' => 'طرابلس']);
            $store->assignments()->firstOrCreate(
                ['rep_id' => $rep->id, 'company_id' => $company->id, 'ends_on' => null],
                ['weekdays' => [6, 0, 1, 2, 3, 4], 'monthly_target' => 4, 'starts_on' => today()],
            );
        }
    }
}
