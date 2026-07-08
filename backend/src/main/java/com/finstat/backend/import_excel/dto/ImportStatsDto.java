package com.finstat.backend.import_excel.dto;

import java.util.List;

public record ImportStatsDto(
        long totalCount,
        long noDateCount,
        String firstMonth,
        String lastMonth,
        List<String> missingMonths
) {}
