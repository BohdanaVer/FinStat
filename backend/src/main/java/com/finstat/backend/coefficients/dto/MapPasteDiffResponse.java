package com.finstat.backend.coefficients.dto;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

public record MapPasteDiffResponse(
        int newCount,
        int changedCount,
        int deactivatedCount,
        List<String> newKeys,
        List<MapPasteChangedEntry> changedEntries
) {
    public record MapPasteChangedEntry(
            String key,
            Map<String, BigDecimal> oldValues,
            Map<String, BigDecimal> newValues
    ) {}
}
