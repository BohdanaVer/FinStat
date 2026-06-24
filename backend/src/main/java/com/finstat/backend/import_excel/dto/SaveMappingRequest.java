package com.finstat.backend.import_excel.dto;

import java.util.Map;

public record SaveMappingRequest(
    Integer tableTypeId,
    int headerRowIndex,
    Map<String, String> mappings
) {}
