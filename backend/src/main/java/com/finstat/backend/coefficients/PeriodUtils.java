package com.finstat.backend.coefficients;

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
     * Compares two YYYY-MM strings.
     * null is treated as "infinity" (greater than any non-null string).
     * Returns negative if a < b, 0 if a == b, positive if a > b.
     */
    static int comparePeriods(String a, String b) {
        if (a == null && b == null) return 0;
        if (a == null) return 1;
        if (b == null) return -1;
        return a.compareTo(b);
    }

    /**
     * Returns true if targetPeriod falls within [validFrom, validTo].
     * validTo == null means open-ended (forever).
     */
    static boolean periodCovers(String validFrom, String validTo, String targetPeriod) {
        if (targetPeriod == null) return false;
        if (comparePeriods(targetPeriod, validFrom) < 0) return false;
        if (validTo != null && comparePeriods(targetPeriod, validTo) > 0) return false;
        return true;
    }
}
