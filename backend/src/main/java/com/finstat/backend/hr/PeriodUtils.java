package com.finstat.backend.hr;

/**
 * Арифметика періодів у форматі "YYYY-MM" (копія патерну з модуля coefficients —
 * модулі не тягнуть чужі package-private утиліти).
 */
class PeriodUtils {

    private PeriodUtils() {}

    static String prevMonth(String yyyyMm) {
        int year = Integer.parseInt(yyyyMm.substring(0, 4));
        int month = Integer.parseInt(yyyyMm.substring(5, 7));
        month--;
        if (month == 0) {
            month = 12;
            year--;
        }
        return String.format("%04d-%02d", year, month);
    }

    static String nextMonth(String yyyyMm) {
        int year = Integer.parseInt(yyyyMm.substring(0, 4));
        int month = Integer.parseInt(yyyyMm.substring(5, 7));
        month++;
        if (month == 13) {
            month = 1;
            year++;
        }
        return String.format("%04d-%02d", year, month);
    }

    /**
     * Порівнює два "YYYY-MM". null трактується як "нескінченність" (більше за будь-який non-null).
     * Повертає &lt;0 якщо a &lt; b, 0 якщо a == b, &gt;0 якщо a &gt; b.
     */
    static int comparePeriods(String a, String b) {
        if (a == null && b == null) return 0;
        if (a == null) return 1;
        if (b == null) return -1;
        return a.compareTo(b);
    }

    /** true, якщо targetPeriod у [validFrom, validTo]; validTo == null = відкритий. */
    static boolean periodCovers(String validFrom, String validTo, String targetPeriod) {
        if (targetPeriod == null) return false;
        if (comparePeriods(targetPeriod, validFrom) < 0) return false;
        if (validTo != null && comparePeriods(targetPeriod, validTo) > 0) return false;
        return true;
    }

    /** Валідація формату "YYYY-MM". */
    static boolean isValidPeriod(String yyyyMm) {
        return yyyyMm != null && yyyyMm.matches("\\d{4}-\\d{2}");
    }
}
