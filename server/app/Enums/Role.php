<?php

namespace App\Enums;

enum Role: string
{
    case Rep = 'rep';
    case Supervisor = 'supervisor';
    case Manager = 'manager';
    case GeneralManager = 'general_manager';

    public function label(): string
    {
        return match ($this) {
            self::Rep => 'مندوب',
            self::Supervisor => 'مشرف',
            self::Manager => 'مدير',
            self::GeneralManager => 'مدير عام',
        };
    }

    /** The role a user of this role reports to. */
    public function reportsTo(): ?self
    {
        return match ($this) {
            self::Rep => self::Supervisor,
            self::Supervisor => self::Manager,
            self::Manager => self::GeneralManager,
            self::GeneralManager => null,
        };
    }
}
