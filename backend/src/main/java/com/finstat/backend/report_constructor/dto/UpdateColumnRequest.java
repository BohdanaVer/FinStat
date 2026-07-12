package com.finstat.backend.report_constructor.dto;

public record UpdateColumnRequest(String displayName, String sourceKey, Boolean hidden) {}
