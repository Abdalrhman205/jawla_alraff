<?php

namespace App\Services;

use App\Enums\Role;
use App\Enums\VisitStatus;
use App\Models\User;
use App\Models\Visit;
use App\Notifications\VisitMoved;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;

/** The only place a report's status changes: rep, then supervisor, then manager, then general manager. */
class VisitWorkflow
{
    public function submit(Visit $visit, User $rep): Visit
    {
        return $this->move($visit, $rep, [VisitStatus::Draft, VisitStatus::Returned], VisitStatus::Submitted, null, function (Visit $visit) use ($rep) {
            abort_unless($visit->items()->exists(), 422, 'سجّل صنفًا واحدًا على الأقل قبل الإرسال.');
            abort_unless($rep->manager_id, 422, 'لا يوجد مشرف مرتبط بحسابك.');
            $visit->supervisor_id = $rep->manager_id;
            $visit->submitted_at = now();
        });
    }

    /** The rep goes back to today's report before the supervisor has acted on it. It stays the same visit. */
    public function reopen(Visit $visit, User $rep): Visit
    {
        return $this->move($visit, $rep, [VisitStatus::Submitted], VisitStatus::Draft, null, function (Visit $visit) {
            abort_unless($visit->visited_on->isToday(), 409, 'يمكن الرجوع إلى زيارة اليوم فقط.');
        });
    }

    public function approve(Visit $visit, User $supervisor, ?string $note): Visit
    {
        return $this->move($visit, $supervisor, [VisitStatus::Submitted], VisitStatus::Approved, $note);
    }

    public function return(Visit $visit, User $supervisor, string $reason): Visit
    {
        return $this->move($visit, $supervisor, [VisitStatus::Submitted], VisitStatus::Returned, $reason);
    }

    public function raise(Visit $visit, User $manager, ?string $note): Visit
    {
        return $this->move($visit, $manager, [VisitStatus::Approved], VisitStatus::Raised, $note);
    }

    public function markSeen(Visit $visit, User $generalManager): Visit
    {
        return $this->move($visit, $generalManager, [VisitStatus::Raised], VisitStatus::Seen);
    }

    /** @param list<VisitStatus> $from */
    private function move(Visit $visit, User $actor, array $from, VisitStatus $to, ?string $note = null, ?callable $before = null): Visit
    {
        [$visit, $changed] = DB::transaction(function () use ($visit, $actor, $from, $to, $note, $before) {
            $visit = Visit::lockForUpdate()->findOrFail($visit->id);

            // A phone that lost its connection may send the same action twice.
            if ($visit->status === $to) {
                return [$visit, false];
            }

            abort_unless(in_array($visit->status, $from, true), 409, 'حالة التقرير الآن: '.$visit->status->label().'.');

            $previous = $visit->status;
            $before && $before($visit);
            $visit->status = $to;
            $visit->save();
            $visit->statusChanges()->create([
                'user_id' => $actor->id,
                'from_status' => $previous->value,
                'to_status' => $to->value,
                'note' => $note,
            ]);

            return [$visit, true];
        });

        if ($changed) {
            Notification::send($this->recipients($visit), new VisitMoved($visit, $actor, $note));
        }

        return $visit;
    }

    /** @return iterable<User> */
    private function recipients(Visit $visit): iterable
    {
        return match ($visit->status) {
            VisitStatus::Submitted => User::whereKey($visit->supervisor_id)->get(),
            VisitStatus::Returned => User::whereKey($visit->rep_id)->get(),
            VisitStatus::Approved => User::whereKey($visit->supervisor->manager_id)->get(),
            VisitStatus::Raised => User::role(Role::GeneralManager)->where('is_active', true)->get(),
            default => [],
        };
    }
}
