package com.finstat.backend.import_excel.dto;

public record DictionaryVariableDto(
    Integer id,
    String systemKey,
    String shortName,
    String dataType,
    String tableType
) {}
