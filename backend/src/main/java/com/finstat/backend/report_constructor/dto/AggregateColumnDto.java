package com.finstat.backend.report_constructor.dto;

import java.util.Map;
import java.util.UUID;

public record AggregateColumnDto(
        UUID id, int columnOrder, String displayName, String kind,
        String fieldKey,
        Map<String, Object> attrAst,
        String aggFunc, UUID sourceColumnId,
        Map<String, Object> derivedAst,
        String constValue
) {}
