package com.finstat.backend.report_constructor.dto;

public record CreateColumnRequest(String displayName, String columnType, String sourceKey, Boolean hidden) {}
