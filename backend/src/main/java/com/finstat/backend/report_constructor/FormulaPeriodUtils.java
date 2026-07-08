package com.finstat.backend.report_constructor;

class FormulaPeriodUtils {

    private FormulaPeriodUtils() {}

    static String prevMonth(String yyyyMm) {
        int year  = Integer.parseInt(yyyyMm.substring(0, 4));
        int month = Integer.parseInt(yyyyMm.substring(5, 7));
        if (--month == 0) { month = 12; year--; }
        return String.format("%04d-%02d", year, month);
    }

    static String nextMonth(String yyyyMm) {
        int year  = Integer.parseInt(yyyyMm.substring(0, 4));
        int month = Integer.parseInt(yyyyMm.substring(5, 7));
        if (++month == 13) { month = 1; year++; }
        return String.format("%04d-%02d", year, month);
    }

    static int compare(String a, String b) {
        if (a == null && b == null) return 0;
        if (a == null) return 1;   // null = ∞
        if (b == null) return -1;
        return a.compareTo(b);
    }
}
