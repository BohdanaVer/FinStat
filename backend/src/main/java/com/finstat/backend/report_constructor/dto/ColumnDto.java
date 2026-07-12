package com.finstat.backend.report_constructor.dto;

import java.util.List;
import java.util.UUID;

public record ColumnDto(UUID id, int columnOrder, String displayName, String columnType, String sourceKey,
                        boolean hidden, List<FormulaPeriodDto> formulaPeriods) {}
