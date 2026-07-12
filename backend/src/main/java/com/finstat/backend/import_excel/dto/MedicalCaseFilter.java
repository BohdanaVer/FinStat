package com.finstat.backend.import_excel.dto;

/**
 * Period range filter — inclusive (yearFrom,monthFrom)..(yearTo,monthTo). Text filters
 * (doctor/package/diagnosis) were removed: the client now fetches the whole range and
 * filters/sorts/searches locally in the DataGrid.
 */
public record MedicalCaseFilter(
    Integer yearFrom,
    Integer monthFrom,
    Integer yearTo,
    Integer monthTo,
    boolean noDate
) {}
