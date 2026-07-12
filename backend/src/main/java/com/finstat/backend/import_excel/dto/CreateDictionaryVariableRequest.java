package com.finstat.backend.import_excel.dto;

public record CreateDictionaryVariableRequest(
    String shortName,
    String dataType,
    String tableType
) {}
