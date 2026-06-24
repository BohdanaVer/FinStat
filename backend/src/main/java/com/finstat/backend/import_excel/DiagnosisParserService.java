package com.finstat.backend.import_excel;

import org.springframework.stereotype.Service;

@Service
class DiagnosisParserService {

    record DiagnosisResult(String cleanCode, String rawText) {}

    DiagnosisResult parse(String rawDiagnosis) {
        if (rawDiagnosis == null || rawDiagnosis.isBlank()) {
            return new DiagnosisResult(null, "");
        }
        String withoutPrefix = rawDiagnosis.replaceAll("^[A-Z0-9]+:\\s*", "").trim();
        String[] parts = withoutPrefix.split("\\s+");
        String cleanCode = parts.length > 0 ? parts[0] : null;
        return new DiagnosisResult(cleanCode, rawDiagnosis.trim());
    }
}
