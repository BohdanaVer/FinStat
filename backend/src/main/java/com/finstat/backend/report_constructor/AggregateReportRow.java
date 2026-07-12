package com.finstat.backend.report_constructor;

import io.hypersistence.utils.hibernate.type.json.JsonBinaryType;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.Type;
import org.hibernate.annotations.UuidGenerator;

import java.time.LocalDateTime;
import java.util.Map;
import java.util.UUID;

/**
 * One computed output row of an {@link AggregateReport} — one unique combination of group-key
 * values for a given period. No DB-level uniqueness constraint: the grouping key set is dynamic
 * (arbitrary field combination), so correctness is enforced by wiping prior rows before recalculating.
 */
@Entity
@Table(name = "aggregate_report_rows")
@Getter
@Setter
class AggregateReportRow {

    @Id
    @UuidGenerator
    private UUID id;

    @Column(name = "aggregate_report_id", nullable = false)
    private UUID aggregateReportId;

    @Column(name = "report_year", nullable = false)
    private int reportYear;

    @Column(name = "report_month", nullable = false)
    private int reportMonth;

    // {field_key: value} for every AggregateGroupKey of this report.
    @Type(JsonBinaryType.class)
    @Column(name = "group_values", nullable = false, columnDefinition = "jsonb")
    private Map<String, Object> groupValues;

    // {aggregateColumnId: value} for every AggregateColumn of this report.
    @Type(JsonBinaryType.class)
    @Column(name = "column_values", nullable = false, columnDefinition = "jsonb")
    private Map<String, Object> columnValues;

    @Column(name = "calculated_at")
    private LocalDateTime calculatedAt;
}
