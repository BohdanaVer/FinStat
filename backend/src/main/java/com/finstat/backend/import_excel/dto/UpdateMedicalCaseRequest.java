package com.finstat.backend.import_excel.dto;

import java.math.BigDecimal;

public record UpdateMedicalCaseRequest(
        String idEmz,
        Integer reportYear,
        Integer reportMonth,
        String packageCode,
        String serviceCode,
        Integer treatmentDuration,
        String mainDiagnosis,
        String doctorName,
        String startDate,
        String endDate,
        String esoDate,
        Boolean statInclusion,
        Boolean reportInclusion,
        BigDecimal reportPayableAmount
) {}
