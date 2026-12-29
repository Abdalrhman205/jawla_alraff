<?php

namespace Tests\Feature;

use App\Enums\Role;
use App\Enums\VisitStatus;
use App\Models\Product;
use App\Models\Store;
use App\Models\User;
use App\Models\Visit;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use PhpOffice\PhpSpreadsheet\IOFactory;
use Tests\TestCase;

class VisitsTest extends TestCase
{
    use RefreshDatabase;

    private int $p1;

    private int $p2;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seedTeam();
        [$this->p1, $this->p2] = Product::where('company_id', $this->hijaz->id)->orderBy('id')->limit(2)->pluck('id')->all();
    }

    private function available(int $product, ?string $expires = null, int $qty = 5): array
    {
        return ['product_id' => $product, 'is_available' => true, 'box_qty' => $qty, 'expires' => $expires];
    }

    public function test_only_the_supervisor_adds_stores_and_only_the_assigned_rep_sees_them(): void
    {
        $this->as($this->rep)->postJson('/api/stores', ['name' => 'محل'])->assertForbidden();
        $id = $this->as($this->supervisor)->postJson('/api/stores', ['name' => 'مماش'])->assertCreated()->json('id');
        $this->as($this->rep)->getJson('/api/schedule')->assertJsonCount(1);

        $assign = ['rep_id' => $this->rep->id, 'company_id' => $this->hijaz->id, 'weekdays' => [0, 6], 'monthly_target' => 8];
        $this->as($this->supervisor)->postJson("/api/stores/$id/assignments", $assign)->assertCreated();
        $this->as($this->rep)->getJson('/api/schedule')->assertJsonCount(2);

        $outsider = User::factory()->create(['manager_id' => User::factory()->role(Role::Supervisor)->create(['manager_id' => $this->manager->id])->id]);
        $this->as($this->supervisor)->postJson("/api/stores/$id/assignments", ['rep_id' => $outsider->id] + $assign)->assertJsonValidationErrors('rep_id');
        $this->as($outsider)->getJson('/api/schedule')->assertJsonCount(0);
    }

    public function test_reassigning_a_store_moves_it_and_keeps_the_old_assignment(): void
    {
        $second = User::factory()->create(['manager_id' => $this->supervisor->id]);
        $this->as($this->supervisor)->postJson("/api/stores/{$this->store->id}/assignments", ['rep_id' => $second->id, 'company_id' => $this->hijaz->id, 'weekdays' => [1], 'monthly_target' => 2])->assertCreated();
        $this->as($this->rep)->getJson('/api/schedule')->assertJsonCount(0);
        $this->as($second)->getJson('/api/schedule')->assertJsonCount(1);
        $this->assertSame(2, $this->store->assignments()->count());
    }

    public function test_report_travels_from_rep_to_general_manager_and_each_step_is_recorded(): void
    {
        $id = $this->draft([$this->available($this->p1)]);
        $this->as($this->supervisor)->getJson("/api/visits/$id")->assertNotFound();

        $this->as($this->rep)->postJson("/api/visits/$id/submit")->assertOk()->assertJsonPath('status', 'submitted');
        $this->as($this->supervisor)->getJson('/api/me')->assertJsonPath('unread_notifications', 1);
        $this->as($this->manager)->getJson("/api/visits/$id")->assertNotFound();
        $this->as($this->manager)->postJson("/api/visits/$id/raise")->assertNotFound();

        $this->as($this->supervisor)->postJson("/api/visits/$id/approve", ['note' => 'جيد'])->assertOk();
        $this->as($this->manager)->postJson("/api/visits/$id/raise")->assertOk();
        $this->as($this->gm)->getJson('/api/me')->assertJsonPath('unread_notifications', 1);
        $this->as($this->gm)->postJson("/api/visits/$id/seen")->assertOk()->assertJsonPath('status', 'seen')->assertJsonCount(4, 'status_changes');
    }

    public function test_sent_report_is_locked_until_returned_with_a_reason(): void
    {
        $id = $this->draft([$this->available($this->p1)]);
        $this->as($this->rep)->postJson("/api/visits/$id/submit")->assertOk();
        $body = ['store_id' => $this->store->id, 'company_id' => $this->hijaz->id, 'visited_on' => today()->toDateString(), 'items' => []];
        $this->as($this->rep)->putJson("/api/visits/$id", $body)->assertConflict();

        $this->as($this->supervisor)->postJson("/api/visits/$id/return")->assertJsonValidationErrors('note');
        $this->as($this->supervisor)->postJson("/api/visits/$id/return", ['note' => 'صحّح التاريخ'])->assertOk();
        $this->draft([$this->available($this->p2)], id: $id);
        $this->as($this->rep)->postJson("/api/visits/$id/submit")->assertOk()->assertJsonCount(1, 'items')->assertJsonPath('items.0.product_id', $this->p2);
    }

    public function test_repeating_a_request_after_a_lost_connection_changes_nothing(): void
    {
        $id = $this->draft([$this->available($this->p1)]);
        $this->draft([$this->available($this->p1)], id: $id);
        $this->as($this->rep)->postJson("/api/visits/$id/submit")->assertOk();
        $this->as($this->rep)->postJson("/api/visits/$id/submit")->assertOk()->assertJsonCount(1, 'status_changes');
        $this->assertSame(1, Visit::count());
        $this->assertSame(1, $this->supervisor->notifications()->count());
    }

    public function test_several_visits_a_day_are_allowed_and_only_sent_ones_count(): void
    {
        $first = $this->draft([$this->available($this->p1)]);
        $this->draft([$this->available($this->p1)]);
        $this->as($this->rep)->getJson('/api/schedule')->assertJsonPath('0.sent_this_month', 0)->assertJsonCount(2, '0.today');
        $this->as($this->rep)->postJson("/api/visits/$first/submit")->assertOk();
        $this->as($this->rep)->getJson('/api/schedule')->assertJsonPath('0.sent_this_month', 1)->assertJsonPath('0.monthly_target', 4)
            ->assertJsonPath('0.last_visit.items.0.box_qty', 5);
    }

    public function test_bad_drafts_are_refused(): void
    {
        $id = str()->uuid();
        $body = ['store_id' => $this->store->id, 'company_id' => $this->hijaz->id, 'visited_on' => today()->toDateString()];
        $foreign = Product::where('company_id', '!=', $this->hijaz->id)->value('id');
        $this->as($this->rep)->putJson("/api/visits/$id", $body + ['items' => [$this->available($foreign)]])->assertJsonValidationErrors('items');
        $unassigned = $this->storeFor($this->supervisor, User::factory()->create(['manager_id' => $this->supervisor->id]));
        $this->as($this->rep)->putJson("/api/visits/$id", ['store_id' => $unassigned->id, 'items' => []] + $body)->assertForbidden();

        $empty = $this->draft([]);
        $this->as($this->rep)->postJson("/api/visits/$empty/submit")->assertUnprocessable();
        $this->assertSame(VisitStatus::Draft, Visit::find($empty)->status);

        $missing = $this->draft([['product_id' => $this->p1, 'is_available' => false, 'box_qty' => 9, 'expires' => '2027-01', 'note' => 'طلبية']]);
        $item = Visit::find($missing)->items()->first();
        $this->assertNull($item->box_qty);
        $this->assertNull($item->expires_on);
        $this->assertSame('طلبية', $item->note);
    }

    public function test_another_rep_or_supervisor_cannot_reach_a_visit(): void
    {
        $id = $this->draft([$this->available($this->p1)]);
        $this->as($this->rep)->postJson("/api/visits/$id/submit")->assertOk();
        $otherSup = User::factory()->role(Role::Supervisor)->create(['manager_id' => $this->manager->id]);
        $otherRep = User::factory()->create(['manager_id' => $otherSup->id]);
        $this->as($otherRep)->getJson("/api/visits/$id")->assertNotFound();
        $this->as($otherSup)->getJson("/api/visits/$id")->assertNotFound();
        $this->as($otherSup)->postJson("/api/visits/$id/approve")->assertNotFound();
        $this->as($otherSup)->putJson("/api/stores/{$this->store->id}", ['name' => 'x'])->assertNotFound();
        $this->as($this->gm)->postJson("/api/visits/$id/approve")->assertForbidden();
    }

    public function test_photos_are_private_and_not_duplicated(): void
    {
        Storage::fake('local');
        $id = $this->draft([$this->available($this->p1)]);
        $photo = ['id' => (string) str()->uuid(), 'product_id' => $this->p1, 'photo' => UploadedFile::fake()->image('shelf.jpg')];
        $this->as($this->rep)->postJson("/api/visits/$id/photos", $photo)->assertCreated()->assertJsonMissingPath('path');
        $this->as($this->rep)->postJson("/api/visits/$id/photos", $photo)->assertOk();
        $this->assertCount(1, Storage::disk('local')->allFiles());
        $this->as($this->rep)->postJson("/api/visits/$id/photos", ['id' => (string) str()->uuid(), 'photo' => UploadedFile::fake()->create('x.php', 1)])->assertUnprocessable();

        $this->as($this->supervisor)->get("/api/photos/{$photo['id']}")->assertNotFound();
        $this->as($this->rep)->postJson("/api/visits/$id/submit")->assertOk();
        $this->as($this->supervisor)->get("/api/photos/{$photo['id']}")->assertOk();
        $this->as($this->rep)->deleteJson("/api/photos/{$photo['id']}")->assertConflict();
    }

    public function test_one_visit_counts_once_however_often_it_is_resent(): void
    {
        $count = fn () => $this->as($this->rep)->getJson('/api/schedule')->json('0.sent_this_month');
        $id = $this->draft([$this->available($this->p1)]);
        $this->assertSame(0, $count());
        $this->as($this->rep)->postJson("/api/visits/$id/submit")->assertOk();
        $this->assertSame(1, $count());

        // The rep goes back to it from the same market.
        $this->as($this->rep)->postJson("/api/visits/$id/reopen")->assertOk()->assertJsonPath('status', 'draft');
        $this->assertSame(1, $count());
        $this->as($this->supervisor)->postJson("/api/visits/$id/approve")->assertNotFound();
        $this->as($this->rep)->deleteJson("/api/visits/$id")->assertConflict();
        $this->as($this->rep)->postJson("/api/visits/$id/submit")->assertOk();
        $this->assertSame(1, $count());

        $this->as($this->supervisor)->postJson("/api/visits/$id/return", ['note' => 'صحّح'])->assertOk();
        $this->assertSame(1, $count());
        $this->as($this->rep)->postJson("/api/visits/$id/submit")->assertOk();
        $this->assertSame(1, $count());

        // Once the supervisor approves it, it is closed to the rep.
        $this->as($this->supervisor)->postJson("/api/visits/$id/approve")->assertOk();
        $this->as($this->rep)->postJson("/api/visits/$id/reopen")->assertConflict();
        $other = $this->draft([$this->available($this->p1)]);
        $this->as($this->rep)->postJson("/api/visits/$other/submit")->assertOk();
        $this->assertSame(2, $count());

        Visit::whereKey($other)->update(['visited_on' => today()->subDay()]);
        $this->as($this->rep)->postJson("/api/visits/$other/reopen")->assertConflict();
    }

    public function test_the_rep_records_a_store_location_once_and_the_supervisor_corrects_it(): void
    {
        $store = $this->store;
        $place = ['latitude' => 32.8872, 'longitude' => 13.1913];
        $outsider = User::factory()->create(['manager_id' => $this->supervisor->id]);
        $this->as($outsider)->putJson("/api/stores/{$store->id}/location", $place)->assertNotFound();
        $this->as($this->rep)->putJson("/api/stores/{$store->id}/location", ['latitude' => 200, 'longitude' => 1])->assertUnprocessable();
        $this->as($this->rep)->putJson("/api/stores/{$store->id}/location", $place)->assertOk();
        $this->as($this->rep)->getJson('/api/schedule')->assertJsonPath('0.store.latitude', 32.8872);
        $this->as($this->rep)->putJson("/api/stores/{$store->id}/location", $place)->assertConflict();
        $this->as($this->supervisor)->putJson("/api/stores/{$store->id}", ['name' => $store->name, 'latitude' => 32.9, 'longitude' => 13.2])->assertOk()->assertJsonPath('latitude', 32.9);
    }

    public function test_only_an_unsent_draft_can_be_deleted(): void
    {
        $id = $this->draft([$this->available($this->p1)]);
        $this->as($this->rep)->postJson("/api/visits/$id/submit")->assertOk();
        $this->as($this->rep)->deleteJson("/api/visits/$id")->assertConflict();
        $draft = $this->draft([$this->available($this->p1)]);
        $this->as(User::factory()->create(['manager_id' => $this->supervisor->id]))->deleteJson("/api/visits/$draft")->assertNoContent();
        $this->assertNotNull(Visit::find($draft));
        $this->as($this->rep)->deleteJson("/api/visits/$draft")->assertNoContent();
        $this->as($this->rep)->deleteJson("/api/visits/$draft")->assertNoContent();
        $this->assertNull(Visit::find($draft));
    }

    public function test_near_expiry_list_is_sorted_and_uses_the_latest_count(): void
    {
        $month = fn (int $n) => today()->startOfMonth()->addMonths($n)->format('Y-m');
        $old = $this->draft([$this->available($this->p1, $month(1)), $this->available($this->p2, $month(-1))], ['visited_on' => today()->subDay()->toDateString()]);
        $this->as($this->supervisor)->getJson('/api/expiring')->assertJsonCount(0);
        $this->as($this->rep)->postJson("/api/visits/$old/submit")->assertOk();
        $this->as($this->supervisor)->getJson('/api/expiring')->assertJsonCount(2)
            ->assertJsonPath('0.product.id', $this->p2)->assertJsonPath('0.is_expired', true)->assertJsonPath('1.is_expired', false);

        // The shelf was restocked with a later date, so the item leaves the list.
        $new = $this->draft([$this->available($this->p1, $month(9))]);
        $this->as($this->rep)->postJson("/api/visits/$new/submit")->assertOk();
        $this->as($this->supervisor)->getJson('/api/expiring')->assertJsonCount(1)->assertJsonPath('0.product.id', $this->p2);
        $this->as($this->rep)->getJson('/api/expiring')->assertForbidden();
    }

    public function test_the_week_shows_only_what_the_rep_sent_and_the_latest_state_of_each_shelf(): void
    {
        $missing = ['product_id' => $this->p2, 'is_available' => false];
        $first = $this->draft([$this->available($this->p1, today()->format('Y-m')), $missing]);
        $this->as($this->rep)->getJson('/api/week')->assertOk()->assertJsonCount(0, 'visits');
        $this->as($this->rep)->postJson("/api/visits/$first/submit")->assertOk();
        $this->as($this->rep)->getJson('/api/week')->assertJsonCount(1, 'visits')
            ->assertJsonPath('visits.0.missing', 1)->assertJsonPath('visits.0.near', 1)->assertJsonPath('visits.0.boxes', 5)
            ->assertJsonPath('missing.0.product.id', $this->p2)->assertJsonPath('missing.0.stores', [$this->store->name])
            ->assertJsonPath('near.0.product.id', $this->p1);

        $this->travel(1)->minutes();
        $second = $this->draft([$this->available($this->p1), $this->available($this->p2)]);
        $this->as($this->rep)->postJson("/api/visits/$second/submit")->assertOk();
        $this->as($this->rep)->getJson('/api/week')->assertJsonCount(2, 'visits')->assertJsonCount(0, 'missing')->assertJsonCount(0, 'near');
        $this->as($this->supervisor)->getJson('/api/week')->assertForbidden();
    }

    public function test_the_supervisor_sees_the_day_of_each_rep_and_the_waiting_reports(): void
    {
        $this->storeFor($this->supervisor, $this->rep, 'مماش');
        Store::create(['supervisor_id' => $this->supervisor->id, 'name' => 'بلا مندوب']);
        $id = $this->draft([$this->available($this->p1), ['product_id' => $this->p2, 'is_available' => false]]);
        $this->as($this->supervisor)->getJson('/api/overview')->assertJsonPath('waiting', 0)->assertJsonPath('unassigned_stores', 1)
            ->assertJsonPath('reps.0.planned', 2)->assertJsonPath('reps.0.done', 0);
        $this->as($this->rep)->postJson("/api/visits/$id/submit")->assertOk();
        $this->as($this->supervisor)->getJson('/api/overview')->assertJsonPath('waiting', 1)->assertJsonPath('reps.0.done', 1);
        $this->as($this->supervisor)->getJson('/api/visits?status=submitted,returned')->assertJsonCount(1, 'data')->assertJsonPath('data.0.missing_count', 1);
        $this->as($this->supervisor)->postJson("/api/visits/$id/return", ['note' => 'صوّر'])->assertOk();
        $this->as($this->supervisor)->getJson('/api/overview')->assertJsonPath('waiting', 0)->assertJsonPath('reps.0.done', 0);
        $this->as($this->rep)->getJson('/api/overview')->assertForbidden();
    }

    public function test_a_list_of_stores_is_added_once_and_the_rep_is_told(): void
    {
        $list = ['rep_id' => $this->rep->id, 'company_id' => $this->hijaz->id, 'weekdays' => [6, 1], 'monthly_target' => 4,
            'stores' => [['name' => 'سوق الشاطئ', 'market' => 'طرابلس'], ['name' => 'قرجي'], ['name' => 'قرجي'], ['name' => 'جهاد مول']]];
        $this->as($this->rep)->postJson('/api/stores/bulk', $list)->assertForbidden();
        $this->as($this->supervisor)->postJson('/api/stores/bulk', $list)->assertOk()
            ->assertExactJson(['added' => ['سوق الشاطئ', 'قرجي'], 'skipped' => ['قرجي', 'جهاد مول']]);
        $this->as($this->supervisor)->postJson('/api/stores/bulk', $list)->assertJsonPath('added', []);
        $this->as($this->rep)->getJson('/api/schedule')->assertJsonCount(3);
        $this->as($this->rep)->getJson('/api/notifications')->assertJsonCount(1)->assertJsonPath('0.data.visit_id', null);

        $outsider = User::factory()->create(['manager_id' => User::factory()->role(Role::Supervisor)->create(['manager_id' => $this->manager->id])->id]);
        $this->as($this->supervisor)->postJson('/api/stores/bulk', ['rep_id' => $outsider->id, 'stores' => [['name' => 'جديد']]] + $list)->assertJsonValidationErrors('rep_id');
        $this->assertDatabaseMissing('stores', ['name' => 'جديد']);
    }

    public function test_changing_the_days_keeps_the_same_assignment(): void
    {
        $assign = fn (array $days) => $this->as($this->supervisor)->postJson("/api/stores/{$this->store->id}/assignments", ['rep_id' => $this->rep->id, 'company_id' => $this->hijaz->id, 'weekdays' => $days, 'monthly_target' => 6])->assertSuccessful();
        $assign([0, 2]);
        $this->assertSame(1, $this->store->assignments()->count());
        $this->as($this->rep)->getJson('/api/schedule')->assertJsonPath('0.weekdays', [0, 2])->assertJsonPath('0.monthly_target', 6);
    }

    public function test_the_month_compares_visits_with_the_target_and_each_role_sees_its_own_teams(): void
    {
        $extra = $this->storeFor($this->supervisor, $this->rep, 'مماش');
        $missing = ['product_id' => $this->p2, 'is_available' => false, 'note' => '=1+1'];
        // Five visits to a store that needs four count as four, and leave the other store unvisited.
        foreach (range(1, 5) as $i) {
            $this->travel(1)->minutes();
            $id = $this->draft([$this->available($this->p1, today()->format('Y-m')), $missing]);
            $this->as($this->rep)->postJson("/api/visits/$id/submit")->assertOk();
        }
        $month = $this->as($this->manager)->getJson('/api/month')->assertOk()
            ->assertJsonPath('visits', ['required' => 8, 'done' => 4, 'sent' => 5])->assertJsonPath('waiting', 0)
            ->assertJsonPath('teams.0.reps.0.sent', 5)->assertJsonPath('behind.0.store.id', $extra->id)->assertJsonPath('behind_count', 1);
        // Not approved yet, so the manager sees the number of visits but not what is in them.
        $month->assertJsonPath('shelf.counted', 0)->assertJsonCount(0, 'missing')->assertJsonPath('expiring', 0);
        $this->as($this->gm)->getJson('/api/month')->assertJsonPath('shelf', ['counted' => 2, 'missing' => 1, 'near' => 1])
            ->assertJsonPath('missing.0.product.id', $this->p2)->assertJsonPath('missing.0.missing', 1);

        $this->as($this->supervisor)->postJson("/api/visits/$id/approve")->assertOk();
        $this->as($this->manager)->getJson('/api/month')->assertJsonPath('waiting', 1)->assertJsonPath('shelf.counted', 2)->assertJsonPath('expiring', 1)->assertJsonPath('expired', 0);
        $this->as($this->manager)->getJson('/api/month?month='.today()->subMonthNoOverflow()->format('Y-m'))->assertJsonPath('visits.sent', 0);

        $this->as($this->manager)->postJson("/api/visits/$id/raise", ['note' => 'للمدير العام'])->assertOk()->assertJsonPath('status_changes.2.note', 'للمدير العام');
        $this->as($this->gm)->getJson("/api/visits/$id")->assertJsonPath('status_changes.2.note', 'للمدير العام');
        foreach ([$this->rep, $this->supervisor] as $user) {
            $this->as($user)->getJson("/api/visits/$id")->assertJsonPath('status_changes.2.note', null);
        }

        $other = User::factory()->role(Role::Manager)->create(['manager_id' => $this->gm->id]);
        $this->as($other)->getJson('/api/month')->assertJsonCount(0, 'teams')->assertJsonPath('visits.required', 0);
        $this->as($other)->getJson("/api/month?rep_id={$this->rep->id}")->assertJsonPath('visits.sent', 0)->assertJsonPath('shelf.counted', 0);
        foreach ([$this->rep, $this->supervisor] as $user) {
            $this->as($user)->getJson('/api/month')->assertForbidden();
            $this->as($user)->getJson('/api/month.xlsx')->assertForbidden();
        }

        $pdf = $this->as($this->manager)->get('/api/month.pdf')->assertOk()->assertHeader('Content-Type', 'application/pdf');
        $this->assertStringStartsWith('%PDF', $pdf->getContent());
        $file = $this->as($this->manager)->get('/api/month.xlsx')->assertOk()->baseResponse->getFile()->getPathname();
        $book = IOFactory::load($file);
        $this->assertSame(['الملخص', 'المندوبون', 'المحلات', 'التقارير', 'الأصناف الناقصة', 'الصلاحية'], $book->getSheetNames());
        $note = $book->getSheetByName('الأصناف الناقصة')->getCell('H2');
        $this->assertSame(['=1+1', 's'], [$note->getValue(), $note->getDataType()], 'a note never becomes a formula');
        $this->assertSame(2, $book->getSheetByName('التقارير')->getHighestRow(), 'only the approved report');
    }
}
