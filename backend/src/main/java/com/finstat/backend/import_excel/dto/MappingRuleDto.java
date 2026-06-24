package com.finstat.backend.import_excel.dto;

import java.util.UUID;

public record MappingRuleDto(
    UUID id,
    String rawExcelHeader,
    String systemKey,
    String shortName
) {}
