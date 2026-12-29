<?php

namespace App\Notifications;

use App\Enums\VisitStatus;
use App\Models\User;
use App\Models\Visit;
use Illuminate\Notifications\Notification;

/** Sent immediately, not queued, because shared hosting may not run a queue worker. */
class VisitMoved extends Notification
{
    public function __construct(private Visit $visit, private User $actor, private ?string $note) {}

    /** @return list<string> */
    public function via(object $notifiable): array
    {
        return ['database'];
    }

    /** @return array<string, mixed> */
    public function toArray(object $notifiable): array
    {
        $store = $this->visit->store->name;

        return [
            'visit_id' => $this->visit->id,
            'status' => $this->visit->status->value,
            'message' => match ($this->visit->status) {
                VisitStatus::Submitted => "أرسل {$this->actor->name} تقرير {$store}.",
                VisitStatus::Returned => "أُرجع تقرير {$store}.",
                VisitStatus::Approved => "اعتمد {$this->actor->name} تقرير {$store}.",
                default => "رفع {$this->actor->name} تقرير {$store}.",
            },
            'note' => $this->note,
        ];
    }
}
