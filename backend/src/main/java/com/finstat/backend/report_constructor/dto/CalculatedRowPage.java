package com.finstat.backend.report_constructor.dto;

import java.util.List;

public record CalculatedRowPage(List<CalculatedRowDto> content, long totalElements, int totalPages, int page, int size) {}
