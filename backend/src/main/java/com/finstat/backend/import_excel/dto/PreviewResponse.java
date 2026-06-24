package com.finstat.backend.import_excel.dto;

import java.util.List;

public record PreviewResponse(
    List<List<String>> rows,
    int suggestedHeaderRowIndex
) {}
