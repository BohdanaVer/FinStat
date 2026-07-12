package com.finstat.backend.report_constructor;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.UuidGenerator;

import java.util.UUID;

/**
 * One level of the grouping hierarchy for an {@link AggregateReport}. {@code keyOrder} is the
 * outer→inner order (0 = broadest group); the whole list is replaced on every save so the user
 * can freely reorder it — this is what makes the grouping hierarchy fully reconfigurable.
 */
@Entity
@Table(
    name = "aggregate_group_keys",
    uniqueConstraints = @UniqueConstraint(columnNames = {"aggregate_report_id", "key_order"})
)
@Getter
@Setter
class AggregateGroupKey {

    @Id
    @UuidGenerator
    private UUID id;

    @Column(name = "aggregate_report_id", nullable = false)
    private UUID aggregateReportId;

    @Column(name = "key_order", nullable = false)
    private int keyOrder;

    // Any dictionary field — core (doctor_name…) or dynamic/JSONB (position…). Resolved the same
    // way as a RAW column's sourceKey (see McFieldResolver).
    @Column(name = "field_key", nullable = false, length = 100)
    private String fieldKey;
}
