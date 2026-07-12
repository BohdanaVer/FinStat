package com.finstat.backend.report_constructor.dto;

import java.util.List;

/** Whole-list replace: order in the list is the grouping hierarchy (key_order), outer→inner. */
public record SaveGroupKeysRequest(List<String> fieldKeys) {}
