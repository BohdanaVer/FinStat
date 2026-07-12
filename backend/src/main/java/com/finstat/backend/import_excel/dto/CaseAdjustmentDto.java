package com.finstat.backend.import_excel.dto;

import java.math.BigDecimal;
import java.util.Map;
import java.util.UUID;

public record CaseAdjustmentDto(
    UUID id,
    UUID medicalCaseId,
    String idEmz,
    Integer reportYear,
    Integer reportMonth,
    BigDecimal amount,
    String packageCode,
    String serviceCode,
    String reason,
    Map<String, Object> dynamicData
) {}
