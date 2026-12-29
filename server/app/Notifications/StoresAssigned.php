<?php

namespace App\Notifications;

use App\Models\User;
use Illuminate\Notifications\Notification;

/** Tells a rep that the supervisor gave them new stores. */
class StoresAssigned extends Notification
{
    /** @param list<string> $names */
    public function __construct(private User $supervisor, private array $names) {}

    /** @return list<string> */
    public function via(object $notifiable): array
    {
        return ['database'];
    }

    /** @return array<string, mixed> */
    public function toArray(object $notifiable): array
    {
        return [
            'visit_id' => null,
            'status' => null,
            'message' => count($this->names) === 1
                ? "أضاف {$this->supervisor->name} إلى محلاتك: {$this->names[0]}."
                : "أضاف {$this->supervisor->name} محلات جديدة إلى قائمتك (".count($this->names).').',
            'note' => count($this->names) === 1 ? null : implode('، ', array_slice($this->names, 0, 10)).(count($this->names) > 10 ? '…' : ''),
        ];
    }
}
