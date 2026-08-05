package com.finstat.backend.import_excel.dto;

import java.util.Map;
import java.util.UUID;

public record SaveMappingRequest(
    Integer tableTypeId,
    int headerRowIndex,
    Map<String, String> mappings,
    /** rawНазваЛікаря → id лікаря у Кадрах (для типів зі стовпцем doctor_name). Може бути null. */
    Map<String, UUID> doctorMappings
) {}
