package com.finstat.backend.import_excel.dto;

import java.util.List;

public record TriageResponse(
    List<ExactMatch> exactMatches,
    List<FuzzyMatch> fuzzyMatches,
    List<String> unmapped
) {
    public record ExactMatch(String rawHeader, String systemKey, String shortName) {}
    public record FuzzyMatch(String rawHeader, String suggestedSystemKey, String suggestedShortName, int similarity) {}
}
