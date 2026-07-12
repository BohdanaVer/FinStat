package com.finstat.backend.report_constructor.dto;

import java.util.List;
import java.util.UUID;

public record ReorderAggregateColumnsRequest(List<ColumnOrderItem> items) {
    public record ColumnOrderItem(UUID columnId, int newOrder) {}
}
