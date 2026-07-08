package com.finstat.backend.import_excel.dto;

import java.util.List;

public record ZvitStatsDto(
        long coveredCount,
        long totalWithDateCount,
        String firstCoveredMonth,
        String lastCoveredMonth,
        List<String> uncoveredMonths
) {}
