package com.finstat.backend.report_constructor.dto;

import java.util.Map;

/**
 * Рядок ієрархічного (з відступами) відображення зведеного звіту.
 * type: GROUP (заголовок групи), DATA (лист), SUBTOTAL (підсумок групи), GRAND_TOTAL (усього).
 * depth — рівень відступу; label — підпис у першому стовпці; columnValues — {columnId: value}.
 */
public record AggregateDisplayRowDto(
        String type,
        int depth,
        String label,
        Map<String, Object> columnValues
) {}
