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

    /**
     * The roles this one may add and correct accounts for: those below it, and for the general manager all of them.
     *
     * @return list<self>
     */
    public function manages(): array
    {
        return match ($this) {
            self::Rep => [],
            self::Supervisor => [self::Rep],
            self::Manager => [self::Rep, self::Supervisor],
            self::GeneralManager => self::cases(),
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
