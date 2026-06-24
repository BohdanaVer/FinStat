package com.finstat.backend.import_excel.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;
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
    String doctorName,
    BigDecimal reportPayableAmount,
    LocalDateTime esoDate,
    Map<String, Object> dynamicData
) {}
