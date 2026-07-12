package com.finstat.backend.report_constructor.dto;

import java.util.UUID;

public record AggregateReportDto(UUID id, String name, UUID sourceTemplateId, String sourceTemplateName) {}
