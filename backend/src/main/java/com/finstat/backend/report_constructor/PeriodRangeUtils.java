package com.finstat.backend.report_constructor;

import java.util.ArrayList;
import java.util.List;

/** (year, month) range iteration — shared by calculateRange() in both report engines. */
final class PeriodRangeUtils {

    private PeriodRangeUtils() {}

    record YearMonth(int year, int month) {}

    static List<YearMonth> monthsInRange(int yearFrom, int monthFrom, int yearTo, int monthTo) {
        List<YearMonth> result = new ArrayList<>();
        int y = yearFrom, m = monthFrom;
        while (y < yearTo || (y == yearTo && m <= monthTo)) {
            result.add(new YearMonth(y, m));
            m++;
            if (m > 12) { m = 1; y++; }
        }
        return result;
    }
}
