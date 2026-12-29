<?php

namespace App\Enums;

enum VisitStatus: string
{
    case Draft = 'draft';
    case Submitted = 'submitted';
    case Returned = 'returned';
    case Approved = 'approved';
    case Raised = 'raised';
    case Seen = 'seen';

    public function label(): string
    {
        return match ($this) {
            self::Draft => 'مسودة',
            self::Submitted => 'بانتظار المشرف',
            self::Returned => 'مُرجع للمندوب',
            self::Approved => 'عند المدير',
            self::Raised => 'عند المدير العام',
            self::Seen => 'مُطّلع عليه',
        };
    }

    public function editableByRep(): bool
    {
        return $this === self::Draft || $this === self::Returned;
    }

    /** @return list<self> */
    public static function visibleToManager(): array
    {
        return [self::Approved, self::Raised, self::Seen];
    }
}
