package com.finstat.backend.report_constructor;

import io.hypersistence.utils.hibernate.type.json.JsonBinaryType;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.Type;
import org.hibernate.annotations.UuidGenerator;

import java.util.Map;
import java.util.UUID;

/**
 * A column of an {@link AggregateReport}, one of five kinds (see {@code kind}):
 * <ul>
 *   <li>{@code FIELD} — the group's representative value of {@code fieldKey} (a dictionary field);</li>
 *   <li>{@code ATTRIBUTE} — a numeric formula evaluated once per group (typically a coefficient lookup);</li>
 *   <li>{@code AGGREGATE} — {@code aggFunc} (SUM/MIN/MAX/COUNT/AVG) over {@code sourceColumnId}'s
 *       values across the group's per-case rows (from the source template's {@code calculated_report_rows});</li>
 *   <li>{@code DERIVED} — a numeric formula over other aggregate columns of the same row (via REF);</li>
 *   <li>{@code CONST} — a fixed value.</li>
 * </ul>
 * Only the fields relevant to {@code kind} are populated; the rest are cleared (see
 * AggregateReportServiceImpl.applyKindConfig).
 */
@Entity
@Table(
    name = "aggregate_columns",
    uniqueConstraints = @UniqueConstraint(columnNames = {"aggregate_report_id", "column_order"})
)
@Getter
@Setter
class AggregateColumn {

    @Id
    @UuidGenerator
    private UUID id;

    @Column(name = "aggregate_report_id", nullable = false)
    private UUID aggregateReportId;

    @Column(name = "column_order", nullable = false)
    private int columnOrder;

    @Column(name = "display_name", nullable = false, length = 200)
    private String displayName;

    @Column(name = "kind", nullable = false, length = 20)
    private String kind;

    @Column(name = "field_key", length = 100)
    private String fieldKey;

    @Type(JsonBinaryType.class)
    @Column(name = "attr_ast", columnDefinition = "jsonb")
    private Map<String, Object> attrAst;

    @Column(name = "attr_expression", columnDefinition = "TEXT")
    private String attrExpression;

    @Column(name = "agg_func", length = 10)
    private String aggFunc;

    @Column(name = "source_column_id")
    private UUID sourceColumnId;

    @Type(JsonBinaryType.class)
    @Column(name = "derived_ast", columnDefinition = "jsonb")
    private Map<String, Object> derivedAst;

    @Column(name = "derived_expression", columnDefinition = "TEXT")
    private String derivedExpression;

    @Column(name = "const_value", length = 500)
    private String constValue;
}
