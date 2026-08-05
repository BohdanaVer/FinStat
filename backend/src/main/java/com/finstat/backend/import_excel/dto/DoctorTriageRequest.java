package com.finstat.backend.import_excel.dto;

import java.util.Map;

/** Мапінг колонок (rawHeader → systemKey), щоб знайти колонку doctor_name у файлі. */
public record DoctorTriageRequest(int headerRowIndex, Map<String, String> columnMappings) {}
