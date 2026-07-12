package com.finstat.backend.hr.dto;

import java.util.List;
import java.util.UUID;

/** Bulk-перевпорядкування: повний новий порядок для набору сутностей. */
public record ReorderRequest(List<OrderItem> items) {
    public record OrderItem(UUID id, int newOrder) {}
}
