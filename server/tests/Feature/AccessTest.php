<?php

namespace Tests\Feature;

use App\Models\VisitPhoto;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class AccessTest extends TestCase
{
    use RefreshDatabase;

    private const REP = ['rep'];

    private const SUPERVISOR = ['supervisor'];

    private const MANAGEMENT = ['supervisor', 'manager', 'general_manager'];

    private const EVERYONE = ['rep', 'supervisor', 'manager', 'general_manager'];

    /** Who may use each address. A new address must be added here, or the test fails. */
    private const ALLOWED = [
        'POST api/logout' => self::EVERYONE,
        'GET api/me' => self::EVERYONE,
        'PUT api/me/password' => self::EVERYONE,
        'GET api/notifications' => self::EVERYONE,
        'POST api/notifications/read' => self::EVERYONE,
        'GET api/products' => self::EVERYONE,
        'GET api/visits' => self::EVERYONE,
        'GET api/visits/{visit}' => self::EVERYONE,
        'GET api/photos/{photo}' => self::EVERYONE,
        'GET api/schedule' => self::REP,
        'GET api/week' => self::REP,
        'PUT api/visits/{visit}' => self::REP,
        'DELETE api/visits/{visit}' => self::REP,
        'POST api/visits/{visit}/submit' => self::REP,
        'POST api/visits/{visit}/reopen' => self::REP,
        'PUT api/stores/{store}/location' => self::REP,
        'POST api/visits/{visit}/photos' => self::REP,
        'DELETE api/photos/{photo}' => self::REP,
        'GET api/overview' => self::SUPERVISOR,
        'POST api/stores' => self::SUPERVISOR,
        'POST api/stores/bulk' => self::SUPERVISOR,
        'PUT api/stores/{store}' => self::SUPERVISOR,
        'POST api/stores/{store}/assignments' => self::SUPERVISOR,
        'DELETE api/assignments/{assignment}' => self::SUPERVISOR,
        'POST api/visits/{visit}/approve' => self::SUPERVISOR,
        'POST api/visits/{visit}/return' => self::SUPERVISOR,
        'POST api/visits/{visit}/raise' => ['manager'],
        'POST api/visits/{visit}/seen' => ['general_manager'],
        'GET api/users' => self::MANAGEMENT,
        'POST api/users' => self::MANAGEMENT,
        'PUT api/users/{user}' => self::MANAGEMENT,
        'GET api/stores' => self::MANAGEMENT,
        'GET api/expiring' => self::MANAGEMENT,
        'GET api/month' => ['manager', 'general_manager'],
        'GET api/month.{format}' => ['manager', 'general_manager'],
        'POST api/products' => ['supervisor', 'general_manager'],
        'PUT api/products/{product}' => ['supervisor', 'general_manager'],
        'POST api/products/{product}/image' => ['supervisor', 'general_manager'],
    ];

    public function test_every_address_refuses_visitors_and_the_wrong_roles(): void
    {
        Storage::fake('local');
        $this->seedTeam();
        $this->withHeader('Referer', 'http://localhost');
        $visit = $this->draft([]);
        $photo = VisitPhoto::create(['id' => (string) str()->uuid(), 'visit_id' => $visit, 'path' => 'visits/x.jpg']);
        $real = ['{visit}' => $visit, '{photo}' => $photo->id, '{store}' => $this->store->id, '{user}' => $this->rep->id,
            '{assignment}' => $this->store->assignments()->value('id'), '{product}' => $this->hijaz->products()->value('id'), '{format}' => 'pdf'];
        $people = ['rep' => $this->rep, 'supervisor' => $this->supervisor, 'manager' => $this->manager, 'general_manager' => $this->gm];

        $found = collect(Route::getRoutes()->getRoutes())->filter(fn ($r) => str_starts_with($r->uri(), 'api/') && $r->uri() !== 'api/login')
            ->map(fn ($r) => $r->methods()[0].' '.$r->uri());
        $this->assertEqualsCanonicalizing(array_keys(self::ALLOWED), $found->values()->all());

        foreach (self::ALLOWED as $address => $roles) {
            [$method, $uri] = explode(' ', strtr($address, $real));
            $this->app['auth']->forgetGuards();
            $this->flushSession();
            $this->assertSame(401, $this->json($method, "/$uri")->status(), "$address is open to visitors");

            foreach (array_diff_key($people, array_flip($roles)) as $role => $person) {
                $this->assertSame(403, $this->as($person)->json($method, "/$uri")->status(), "$address is open to $role");
            }
        }
    }

    public function test_every_answer_tells_the_browser_what_is_allowed(): void
    {
        foreach (['/api/me', '/up'] as $address) {
            $this->getJson($address)->assertHeader('X-Content-Type-Options', 'nosniff')->assertHeader('X-Frame-Options', 'DENY')
                ->assertHeader('Content-Security-Policy')->assertHeaderMissing('Strict-Transport-Security');
        }
        $this->getJson('https://localhost/api/me')->assertHeader('Strict-Transport-Security');
    }
}
