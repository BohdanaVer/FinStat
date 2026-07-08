package com.finstat.backend.report_constructor.dto;

import java.util.List;
import java.util.UUID;

public record RemarkDto(UUID id, String name, int displayOrder, List<RemarkConditionDto> conditions) {}
