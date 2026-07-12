package com.finstat.backend.hr;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.YearMonth;

/**
 * Підрахунок робочих днів (будні Пн–Пт, без державних свят) —
 * еквівалент Excel-функції NETWORKDAYS без списку свят.
 */
class WorkingDays {

    private WorkingDays() {}

    /** Кількість буднів (Пн–Пт) у місяці. */
    static int inMonth(YearMonth month) {
        return between(month.atDay(1), month.atEndOfMonth());
    }

    /**
     * Кількість буднів (Пн–Пт) у діапазоні [from, to] включно.
     * Якщо from &gt; to — 0.
     */
    static int between(LocalDate from, LocalDate to) {
        if (from == null || to == null || from.isAfter(to)) {
            return 0;
        }
        int count = 0;
        for (LocalDate d = from; !d.isAfter(to); d = d.plusDays(1)) {
            DayOfWeek dow = d.getDayOfWeek();
            if (dow != DayOfWeek.SATURDAY && dow != DayOfWeek.SUNDAY) {
                count++;
            }
        }
        return count;
    }
}
