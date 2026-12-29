<?php

namespace App\Http\Controllers\Api;

use App\Enums\Role;
use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\ValidationException;

class UserController extends Controller
{
    public function index(Request $request)
    {
        return User::visibleTo($request->user())->with('manager:id,name', 'roles')->orderBy('name')->get()
            ->map(fn (User $user) => $this->present($user));
    }

    public function store(Request $request)
    {
        $data = $this->placed($request->user(), $request->validate($this->rules($request->user()) + ['password' => ['required', Password::min(8)]]));

        return response()->json($this->present($this->persist(new User, $data)), 201);
    }

    public function update(Request $request, User $user)
    {
        abort_unless(User::visibleTo($request->user())->whereKey($user->id)->exists() && in_array($user->role, $request->user()->role->manages(), true), 404);
        $data = $this->placed($request->user(), $request->validate($this->rules($request->user(), $user) + ['password' => ['sometimes', Password::min(8)]]));
        $role = Role::from($data['role']);

        $suspending = $user->is_active && ! ($data['is_active'] ?? true);
        $moving = $role !== $user->role || ($data['manager_id'] ?? null) !== $user->manager_id;

        if (($role !== $user->role || $suspending) && $user->team()->where('is_active', true)->exists()) {
            throw ValidationException::withMessages(['role' => 'انقل فريق هذا الحساب إلى مسؤول آخر أولًا.']);
        }
        if ($moving && $user->assignments()->whereNull('ends_on')->exists()) {
            throw ValidationException::withMessages(['manager_id' => 'أنهِ تعيين محلات هذا المندوب قبل نقله أو تغيير دوره.']);
        }
        if ($user->is($request->user()) && ($role !== $user->role || ! ($data['is_active'] ?? true))) {
            throw ValidationException::withMessages(['role' => 'لا يمكنك إيقاف حسابك أو تغيير دورك.']);
        }

        return $this->present($this->persist($user, $data));
    }

    private function persist(User $user, array $data): User
    {
        return DB::transaction(function () use ($user, $data) {
            $user->fill(Arr::except($data, 'role'))->save();
            $user->unsetRelation('roles');
            $user->syncRoles($data['role']);
            // Whoever still uses the old password, or an account that was stopped, is signed out everywhere.
            if (isset($data['password']) || ! $user->is_active) {
                DB::table('sessions')->where('user_id', $user->id)->where('id', '!=', request()->hasSession() ? request()->session()->getId() : '')->delete();
            }

            return $user;
        });
    }

    private function present(User $user): array
    {
        return $user->toArray() + ['role' => $user->role, 'role_label' => $user->role->label()];
    }

    private function rules(User $actor, ?User $user = null): array
    {
        return [
            'name' => ['required', 'string', 'max:255'],
            'username' => ['required', 'string', 'max:60', 'alpha_dash:ascii', Rule::unique('users')->ignore($user)],
            'phone' => ['nullable', 'string', 'max:30'],
            'role' => ['required', Rule::enum(Role::class)->only($actor->role->manages())],
            'manager_id' => ['nullable', 'integer'],
            'is_active' => ['boolean'],
        ];
    }

    /**
     * Puts the account under the right person: directly under whoever adds it, or under someone in their own team.
     *
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    private function placed(User $actor, array $data): array
    {
        $role = Role::from($data['role']);
        $expected = $role->reportsTo();
        $data['manager_id'] ??= null;

        if ($expected === $actor->role && $actor->role !== Role::GeneralManager) {
            $data['manager_id'] = $actor->id;

            return $data;
        }
        $valid = $expected
            ? User::role($expected)->visibleTo($actor)->whereKey($data['manager_id'])->where('is_active', true)->exists()
            : $data['manager_id'] === null;

        if (! $valid) {
            throw ValidationException::withMessages(['manager_id' => $expected
                ? "حساب ال{$role->label()} يجب أن يتبع حساب {$expected->label()} نشطًا في فريقك."
                : 'المدير العام لا يتبع أحدًا.']);
        }

        return $data;
    }
}
