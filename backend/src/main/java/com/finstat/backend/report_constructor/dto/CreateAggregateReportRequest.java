package com.finstat.backend.report_constructor.dto;

import java.util.UUID;

public record CreateAggregateReportRequest(String name, UUID sourceTemplateId) {}
