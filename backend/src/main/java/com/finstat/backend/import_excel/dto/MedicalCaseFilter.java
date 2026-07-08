package com.finstat.backend.import_excel.dto;

public record MedicalCaseFilter(
    Integer year,
    Integer month,
    String doctorName,
    String packageCode,
    String mainDiagnosis,
    boolean noDate
) {}
