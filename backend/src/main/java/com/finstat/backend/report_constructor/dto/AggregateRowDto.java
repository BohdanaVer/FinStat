package com.finstat.backend.report_constructor.dto;

import java.util.Map;
import java.util.UUID;

public record AggregateRowDto(UUID id, Map<String, Object> groupValues, Map<String, Object> columnValues) {}
