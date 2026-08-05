package com.finstat.backend.import_excel.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public record MedicalCaseDto(
    UUID id,
    String idEmz,
    Integer reportYear,
    Integer reportMonth,
    String packageCode,
    String serviceCode,
    Integer treatmentDuration,
    String[] interventionsCodes,
    String mainDiagnosis,
    Boolean statInclusion,
    Boolean reportInclusion,
    String doctorName,
    UUID doctorId,
    /** ПІБ змапованого лікаря з Кадрів; якщо не змапований — сирий doctorName. Показувати це, не id. */
    String doctorDisplayName,
    LocalDateTime startDate,
    LocalDateTime endDate,
    BigDecimal reportPayableAmount,
    LocalDateTime esoDate,
    List<BigDecimal> adjustmentAmounts,
    Map<String, Object> dynamicData
) {}
