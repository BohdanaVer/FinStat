package com.finstat.backend.import_excel.dto;

import java.util.List;
import java.util.UUID;

/**
 * Тріаж лікарів з файлу (аналог TriageResponse для колонок):
 * exact — точний збіг зі збереженим мапінгом (авто),
 * fuzzy — схожий (пропонуємо, можна змінити),
 * unmapped — без збігу (вибрати зі списку або додати нового).
 */
public record DoctorTriageResponse(
        List<ExactMatch> exactMatches,
        List<FuzzyMatch> fuzzyMatches,
        List<String> unmapped
) {
    public record ExactMatch(String rawName, UUID doctorId, String fullName) {}
    public record FuzzyMatch(String rawName, UUID suggestedDoctorId, String suggestedFullName, int similarity) {}
}
