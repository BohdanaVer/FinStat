package com.finstat.backend.report_constructor.dto;

import java.util.Map;
import java.util.UUID;

public record CalculatedRowDto(UUID id, UUID medicalCaseId, String idEmz, String doctorName, String packageCode,
                               Map<String, Object> columnValues, Map<String, Object> remarksFlags,
                               String[] remarksList, boolean included) {}
