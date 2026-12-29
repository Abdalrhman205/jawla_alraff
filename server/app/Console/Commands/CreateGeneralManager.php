<?php

namespace App\Console\Commands;

use App\Enums\Role;
use App\Models\User;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;

class CreateGeneralManager extends Command
{
    protected $signature = 'jawla:general-manager {username} {name}';

    protected $description = 'Create the first general manager account; the password is typed, never passed as an argument';

    public function handle(): int
    {
        $data = [...$this->arguments(), 'password' => $this->secret('كلمة المرور (8 أحرف على الأقل)')];
        $validator = Validator::make($data, [
            'username' => ['required', 'alpha_dash:ascii', 'unique:users'],
            'name' => ['required'],
            'password' => ['required', 'min:8'],
        ]);

        if ($validator->fails()) {
            $this->error($validator->errors()->first());

            return self::FAILURE;
        }

        DB::transaction(fn () => User::create($validator->validated())->assignRole(Role::GeneralManager));
        $this->info('أُنشئ حساب المدير العام.');

        return self::SUCCESS;
    }
}
