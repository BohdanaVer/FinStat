package com.finstat.backend.import_excel.dto;

import java.util.List;

public record MedicalCasePage(
    List<MedicalCaseDto> content,
    long totalElements,
    int totalPages,
    int page,
    int size
) {}
